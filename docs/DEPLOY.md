# Deploy e imagens publicadas

Este documento descreve como as imagens são publicadas no GitHub Container Registry (GHCR), como verificar a procedência e o SBOM de cada build e como fazer deploy (e rollback) da stack em um host com Docker.

## Visão geral do pipeline

```
push em main ──┐
tag v*.*.*  ───┼─► Release
workflow_dispatch ┘
        │
        ├─► publish (matriz api + web)
        │     ├─ buildx build --push
        │     ├─ provenance SLSA (mode=max) + SBOM attestation
        │     └─ SBOM SPDX como artefato da execução
        │
        ├─► smoke: sobe a stack com as imagens publicadas e valida / e /api/v1/products
        │
        └─► deploy (manual, opcional): SSH no host, pull da tag escolhida e restart
```

O workflow está em [`.github/workflows/release.yml`](../.github/workflows/release.yml). O `ci.yml` continua responsável por testes, cobertura e E2E; o `release.yml` só publica o que já passou pelo CI no `main` ou em uma tag.

## Imagens e tags

As imagens ficam no namespace do repositório:

| Componente | Imagem | Contexto de build |
|------------|--------|-------------------|
| API | `ghcr.io/xvini777x/ecommerce-fullstack/api` | `ecommerce-api/` |
| Web | `ghcr.io/xvini777x/ecommerce-fullstack/web` | `frontend/` |

Tags geradas:

| Tag | Quando é criada | Uso recomendado |
|-----|-----------------|-----------------|
| `latest` | push de tag `v*.*.*` | demonstração / ambiente de teste |
| `X.Y.Z` e `X.Y` | push de tag `v*.*.*` | releases versionadas |
| `edge` | push em `main` | validar o estado mais recente |
| `sha-<commit completo>` | todo build | deploy imutável e rollback preciso |

O prefixo das imagens é calculado em minúsculas a partir de `github.repository`, então o mesmo workflow funciona em forks sem ajustes.

## Rodando as imagens publicadas

Na raiz do repositório, use o override de produção. Ele troca o `build:` local pelas imagens do GHCR e força `pull_policy: always`:

```bash
export IMAGE_TAG=sha-<commit>   # ou latest / 1.2.3 / edge
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-build
```

O `.env` continua sendo necessário: `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_PRIVATE_KEY` e `MFA_ENCRYPTION_KEY` são obrigatórios (veja [`.env.example`](../.env.example)). Gere a chave de MFA com `openssl rand -base64 32` e mantenha `SEED_ENABLED=false` em produção.

Pacotes do GHCR nascem **privados**. Para consumir as imagens em outro host, faça login com um token com escopo `read:packages`:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u xVini777x --password-stdin
```

Ou torne os pacotes públicos em **Packages → Package settings → Change visibility**. Para um portfólio, imagens públicas facilitam a avaliação por recrutadores.

## Verificando a cadeia de suprimentos

Cada build publica quatro artefatos de integridade:

1. **SBOM SPDX** (`sbom-api` e `sbom-web`) como artefato da execução do workflow;
2. **Attestation de SBOM** anexada à imagem no registry (`sbom: true` no buildx);
3. **Provenance SLSA** no modo `max` (`provenance: mode=max`);
4. **Assinatura cosign (keyless)**: cada imagem é assinada com uma chave efêmera emitida pelo Sigstore (Fulcio) usando a identidade OIDC do GitHub Actions, com registro no transparency log Rekor.

O SBOM fica disponível em **Actions → Release → execução → Artifacts**. Para validar a assinatura de uma imagem publicada:

```bash
cosign verify \
  --certificate-identity-regexp '^https://github.com/xVini777x/ecommerce-fullstack/' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' \
  ghcr.io/xvini777x/ecommerce-fullstack/api:latest
```

Para validar a provenance com o GitHub CLI:

```bash
gh attestation verify \
  oci://ghcr.io/xvini777x/ecommerce-fullstack/api:latest \
  --repo xVini777x/ecommerce-fullstack
```

Para inspecionar os manifests e attestations anexados:

```bash
docker buildx imagetools inspect ghcr.io/xvini777x/ecommerce-fullstack/api:latest
```

Em produção, prefira fixar o **digest** (`image@sha256:...`) ou a tag `sha-<commit>` em vez de `latest`, garantindo que o host rode exatamente o artefato validado pelo smoke test.

## Deploy em um host com Docker

### Pré-requisitos

- Host Linux com Docker Engine e o plugin Compose v2;
- repositório clonado no caminho configurado em `DEPLOY_PATH` (ex.: `/opt/ecommerce`);
- `.env` preenchido no host (nunca versionado);
- acesso de leitura ao GHCR (pacote público ou `docker login` no host);
- proxy reverso com TLS na frente da porta `WEB_PORT` (Caddy, Traefik ou Nginx).

Exemplo de `Caddyfile` para HTTPS automático:

```caddyfile
demo.exemplo.com {
    reverse_proxy 127.0.0.1:8080
}
```

Com HTTPS, ajuste o `.env`:

```dotenv
COOKIE_SECURE=true
CORS_ALLOWED_ORIGINS=https://demo.exemplo.com
SEED_ENABLED=false
SWAGGER_ENABLED=false
RATE_LIMIT_ENABLED=true
MFA_ENCRYPTION_KEY=<openssl rand -base64 32>
```

### Habilitando o job de deploy

O job `deploy` só roda em `workflow_dispatch` e quando a variável `DEPLOY_ENABLED` vale `true`. Configure em **Settings → Secrets and variables → Actions**:

| Tipo | Nome | Conteúdo |
|------|------|----------|
| Variable | `DEPLOY_ENABLED` | `true` para habilitar o job |
| Variable | `DEPLOY_PATH` | caminho do repositório no host (ex.: `/opt/ecommerce`) |
| Variable | `DEPLOY_URL` | URL pública (ex.: `https://demo.exemplo.com`) |
| Secret | `DEPLOY_HOST` | hostname ou IP do servidor |
| Secret | `DEPLOY_USER` | usuário SSH com acesso ao Docker |
| Secret | `DEPLOY_SSH_KEY` | chave privada SSH (sem passphrase) |

Recomenda-se criar o environment **production** em **Settings → Environments**, com required reviewers e/ou branch restriction. O job usa esse environment, então o deploy manual pode exigir aprovação.

### Executando o deploy

1. Abra **Actions → Release → Run workflow**;
2. escolha o branch `main`;
3. informe `image_tag` (`latest`, `1.2.3` ou `sha-<commit>`);
4. aguarde `publish` e `smoke` e aprove o environment, se configurado.

O job faz `git pull` do `main` no host, `docker compose ... pull`, `up -d --remove-orphans` e valida `GET /api/v1/products` na URL pública. Se a validação falhar, o job falha e a stack anterior continua disponível para rollback.

### Deploy manual (sem o workflow)

```bash
cd /opt/ecommerce
git pull --ff-only origin main
export IMAGE_TAG=sha-<commit>
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans
docker image prune -f
curl -fsS https://demo.exemplo.com/api/v1/products >/dev/null
```

### Rollback

Como cada build tem uma tag imutável `sha-<commit>`, o rollback é só reexecutar o deploy com a tag anterior:

```bash
cd /opt/ecommerce
export IMAGE_TAG=sha-<commit-anterior>
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans
```

O banco não é revertido automaticamente. As migrations Flyway são versionadas em `ecommerce-api/src/main/resources/db/migration/`; mudanças destrutivas devem ser planejadas com migração compatível (expand/contract).

## Alternativas gerenciadas

O `docker-compose.prod.yml` também serve de referência para plataformas que aceitam imagem de container:

- **Render / Railway**: aponte o serviço para `ghcr.io/xvini777x/ecommerce-fullstack/api` e `.../web`, configure as variáveis do `.env` e use o health check `/api/v1/products`;
- **Fly.io**: `fly launch --image ghcr.io/.../api:latest` para a API e um app separado para o Nginx, ou um único app com proxy;
- **Kubernetes**: use as mesmas imagens com `readinessProbe` em `/api/v1/products` e `livenessProbe` em `/actuator/health` (interno).

Em qualquer opção, mantenha `COOKIE_SECURE=true`, CORS restrito à origem pública, `SEED_ENABLED=false`, `MFA_ENCRYPTION_KEY` definida e TLS terminado antes da aplicação. O override `docker-compose.prod.yml` já aplica `SEED_ENABLED=false` e `COOKIE_SECURE=true` por padrão, mas os segredos (`MFA_ENCRYPTION_KEY`, `JWT_PRIVATE_KEY`, senhas) precisam estar no `.env` do host.
