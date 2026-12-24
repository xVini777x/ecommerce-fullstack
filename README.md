[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![Security](../../actions/workflows/security.yml/badge.svg)](../../actions/workflows/security.yml)
[![Release](../../actions/workflows/release.yml/badge.svg)](../../actions/workflows/release.yml)

# E-commerce full-stack — Spring Boot + Angular

Este repositório contém um e-commerce completo dividido em dois projetos: uma API REST em **Java 21 com Spring Boot 4** (`ecommerce-api/`) e uma interface web em **Angular 22** (`frontend/`). Juntos, eles cobrem o fluxo principal de uma loja: catálogo, carrinho, checkout, pagamento simulado, histórico de pedidos e administração do catálogo.

O projeto foi construído como portfólio backend/full-stack, com atenção especial a boas práticas de arquitetura, testes, containerização e segurança. O modelo de ameaças e os detalhes dos controles de segurança estão em [`docs/SECURITY.md`](docs/SECURITY.md).

## O que o sistema faz

- **Catálogo**: listagem pública de categorias e produtos, com busca paginada por nome, filtro por categoria e ordenação. Apenas administradores criam, editam e excluem produtos e categorias.
- **Contas e perfis**: cadastro e login de clientes, com dois papéis (`CUSTOMER` e `ADMIN`). O cliente acessa apenas o próprio carrinho e os próprios pedidos. Administradores podem ativar **MFA (TOTP)** pelo painel (`/admin/mfa`), com segredo cifrado em repouso e proteção contra reenvio do mesmo código.
- **Carrinho**: cada usuário autenticado tem um carrinho com adição, alteração de quantidade, remoção e limpeza de itens.
- **Pedidos e pagamento**: o checkout transforma o carrinho em pedido, baixa o estoque (com optimistic locking em produto e pedido para evitar venda/processamento duplicado em concorrência) e limpa o carrinho. O pagamento é simulado e muda o pedido de `PENDING` para `PAID`. O cancelamento devolve os itens ao estoque. Administradores atualizam o status seguindo as transições válidas (`PENDING → PAID → SHIPPED → DELIVERED` ou `CANCELLED`).
- **Painel administrativo no frontend**: estatísticas de estoque, busca/filtro de produtos, CRUD completo em diálogos e tela de segurança para ativar/desativar MFA.
- **Cache**: as leituras de catálogo usam Redis (ou cache em memória em desenvolvimento, se preferir), com invalidação após checkout e mudança de status.
- **Dados de demonstração**: quando `SEED_ENABLED=true`, um seed cria usuários e produtos de exemplo no primeiro start (desabilitado por padrão no compose/produção).

## Tecnologias

**Backend (`ecommerce-api/`)**

| Item | O que é usado |
|------|---------------|
| Linguagem / framework | Java 21, Spring Boot 4.2 (Web MVC, Validation, Cache, Actuator) |
| Segurança | Spring Security 7, JWT de acesso RS256 com JWKS (Nimbus JOSE+JWT 10.11), refresh tokens opacos, BCrypt, MFA TOTP (AES-256-GCM em repouso) |
| Persistência | Spring Data JPA / Hibernate 7, PostgreSQL 17, Flyway (migrations) |
| Cache | Spring Cache + Redis 8 (Lettuce) |
| Documentação da API | SpringDoc OpenAPI 3 / Swagger UI |
| Mapeamento e boilerplate | MapStruct 1.6, Lombok |
| Observabilidade | Actuator (health/liveness/readiness + Prometheus), logs estruturados em JSON |
| Testes | JUnit 5, Mockito, H2 (modo PostgreSQL), Testcontainers, JaCoCo |
| Build | Maven Wrapper (`mvnw`) |

**Frontend (`frontend/`)**

| Item | O que é usado |
|------|---------------|
| Framework | Angular 22 (standalone, zoneless, signals, `OnPush`, control flow `@if/@for`) |
| Estado | NgRx Signals (`signalStore`) |
| Estilo e componentes | Tailwind CSS v4, Angular Material/CDK, Swiper, `@ng-icons/lucide` |
| HTTP e formulários | `HttpClient` com interceptor funcional, Reactive Forms |
| Testes | Vitest + `@vitest/coverage-v8` (unitários e cobertura) e Playwright (E2E) |

**Infraestrutura**

- Dockerfiles multi-stage com containers rodando como usuário não-root.
- `docker-compose.yml` na raiz com Nginx servindo o frontend e fazendo proxy para a API.
- GitHub Actions com CI, análise de segurança e Dependabot.

## Arquitetura

```mermaid
flowchart LR
    subgraph Client["Navegador"]
        SPA["Angular SPA"]
    end

    subgraph Host["Docker host"]
        NGINX["Nginx (web)"]
        API["API Spring Boot"]
        subgraph Internal["Rede interna"]
            PG[("PostgreSQL 17")]
            RD[("Redis 8")]
        end
    end

    SPA -->|"HTTPS"| NGINX
    NGINX -->|"proxy /api/"| API
    API --> PG
    API --> RD
```

O Nginx é o único serviço com porta publicada; ele serve o build do Angular e encaminha `/api/` para a API, que acessa o PostgreSQL e o Redis apenas pela rede interna do Docker.

## Como funciona a autenticação

O login gera duas credenciais com propósitos diferentes:

1. Um **access token JWT**, com validade de 15 minutos, devolvido no corpo da resposta. O frontend o mantém apenas em memória, nunca em `localStorage`.
2. Um **refresh token opaco** de 256 bits, enviado em um cookie `HttpOnly`, `SameSite=Strict` e restrito ao caminho `/api/v1/auth`. No banco fica apenas o hash SHA-256 desse token.

O access token é assinado com **RS256** (chave privada RSA, com `kid` no header para rotação de chaves); a chave pública é exposta em `/.well-known/jwks.json` para consumidores externos.

Contas de administrador podem habilitar **MFA (TOTP)** pelo painel (`/admin/mfa`). Nesse caso, o login devolve `202` com um token de desafio curto; o frontend exibe a tela de código de 6 dígitos e o segundo fator é validado em `POST /api/v1/auth/mfa/verify`. O segredo TOTP é cifrado em repouso com AES-256-GCM (`MFA_ENCRYPTION_KEY`) e cada código é aceito uma única vez (anti-replay por passo de tempo persistido).

Quando o access token expira ou a página é recarregada, o frontend chama `POST /api/v1/auth/refresh` (o cookie vai junto) e recebe um novo access token. Cada refresh invalida o token anterior e emite outro, com atualização condicional atômica no banco. Se um token já usado for apresentado de novo, o servidor entende que houve vazamento e revoga todas as sessões daquele usuário. O logout (`POST /api/v1/auth/logout`) revoga o token no servidor e apaga o cookie.

O código do frontend que implementa esse fluxo está em `frontend/src/app/core/stores/auth.store.ts` e `frontend/src/app/core/interceptors/auth.interceptor.ts`. No backend, a lógica fica em `ecommerce-api/src/main/java/com/portfolio/ecommerce/security/`.

```mermaid
sequenceDiagram
    autonumber
    participant B as Navegador (SPA)
    participant N as Nginx
    participant A as API Spring Boot
    participant D as PostgreSQL

    Note over B: sessão nova
    B->>N: GET /api/v1/auth/csrf
    N->>A: proxy
    A-->>B: cookie XSRF-TOKEN (legível por JS)

    B->>N: POST /api/v1/auth/login (credenciais + header X-XSRF-TOKEN)
    N->>A: proxy
    A->>D: valida senha (BCrypt) e grava refresh (hash SHA-256)
    A-->>B: access token (corpo) + cookie refresh HttpOnly/SameSite=Strict

    Note over B: access token só em memória
    B->>N: GET /api/v1/products (Authorization: Bearer)
    N->>A: proxy
    A-->>B: 200

    Note over B: access token expira ou a página recarrega
    B->>N: POST /api/v1/auth/refresh (cookie refresh)
    N->>A: proxy
    A->>D: valida hash e rotaciona (revoga o antigo, emite outro)
    A-->>B: novo access token + novo cookie refresh

    Note over B: logout
    B->>N: POST /api/v1/auth/logout (X-XSRF-TOKEN + cookie)
    N->>A: proxy
    A->>D: revoga o refresh token
    A-->>B: cookie apagado (Max-Age=0)
```

## Estrutura do repositório

```
.
├── ecommerce-api/            # API REST Spring Boot
│   ├── src/main/java/com/portfolio/ecommerce/
│   │   ├── catalog/          # categorias e produtos
│   │   ├── cart/             # carrinho
│   │   ├── order/            # pedidos, itens, status e eventos
│   │   ├── payment/          # pagamento simulado
│   │   ├── security/         # usuários, JWT/JWKS, refresh tokens, MFA, auditoria, filtros
│   │   ├── common/           # exceções, ApiError, PageResponse, BaseEntity
│   │   ├── config/           # segurança, OpenAPI, seed
│   │   └── observability/    # métricas de negócio
│   └── src/main/resources/db/migration/   # Flyway (V1–V5)
├── frontend/                 # SPA Angular
│   ├── src/app/core/         # guards, interceptor, serviços, stores, utils
│   ├── src/app/pages/        # home, catálogo, detalhe, carrinho, checkout,
│   │                         # pedidos, login, cadastro, admin, admin/mfa, 404
│   ├── e2e/                  # jornadas críticas em Playwright
│   ├── playwright.config.ts  # configuração dos testes E2E
│   ├── nginx.conf            # headers de segurança, proxy /api/, fallback SPA
│   └── Dockerfile
├── docs/SECURITY.md          # modelo de ameaças, controles e mapeamentos OWASP (Top 10 2025, API 2023, ASVS 5.0)
├── docs/DEPLOY.md            # imagens no GHCR, SBOM, deploy e rollback
├── docs/ADR.md               # registros das decisões de arquitetura (ADRs)
├── .github/workflows/        # ci.yml, security.yml e release.yml
├── docker-compose.yml        # stack completa (web, api, postgres, redis)
├── docker-compose.prod.yml   # override que usa as imagens publicadas no GHCR
├── docker-compose.observability.yml  # override Prometheus + Grafana
├── observability/            # config do Prometheus/Alertmanager e provisioning do Grafana
├── zap/zap.conf              # configuração do OWASP ZAP (DAST no CI)
├── .env.example              # modelo de variáveis de ambiente
├── LICENSE                   # licença MIT
└── README.md
```

Cada subprojeto tem seu próprio README com mais detalhes: [`ecommerce-api/README.md`](ecommerce-api/README.md) e [`frontend/README.md`](frontend/README.md).

## Como rodar

### Opção 1 — Stack completa com Docker Compose

Pré-requisito: Docker com Compose v2. A partir da raiz do repositório:

```bash
cp .env.example .env    # no PowerShell: Copy-Item .env.example .env
```

Abra o `.env` e defina segredos próprios:

- `JWT_PRIVATE_KEY` (RSA PKCS#8, em Base64): `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 | openssl pkcs8 -topk8 -nocrypt -outform DER | base64 -w0`;
- `MFA_ENCRYPTION_KEY` (AES-256, Base64 de 32 bytes): `openssl rand -base64 32`;
- `GRAFANA_ADMIN_PASSWORD`, se for subir a stack de observabilidade.

O `.env.example` já vem *fail-safe* com `SEED_ENABLED=false` (as contas de demonstração só são criadas com opt-in explícito) e `COOKIE_SECURE=false` (apenas para o compose local em HTTP). Para criar as contas de demonstração em ambiente local/demo, defina `SEED_ENABLED=true`. Depois:

```bash
docker compose up --build
```

Acesse <http://localhost:8080>.

O que sobe nesse compose:

- `web`: Nginx com o build de produção do Angular, servindo a aplicação e encaminhando `/api/` para o container da API. É o único serviço com porta publicada no host (`WEB_PORT`, padrão `8080`).
- `api`: a API Spring Boot rodando com o profile `prod`, sem porta publicada no host.
- `postgres` e `redis`: ficam em uma rede interna do Docker, sem acesso externo. O Redis exige senha.

Nesse modo o Swagger e o Actuator não ficam expostos pelo Nginx. O `.env.example` traz `COOKIE_SECURE=false` e `SEED_ENABLED=false` para o compose local em HTTP; o override de produção (`docker-compose.prod.yml`) usa `COOKIE_SECURE=true` e `SEED_ENABLED=false` por padrão.

Contas criadas pelo seed (apenas com `SEED_ENABLED=true`):

| Perfil | E-mail | Senha |
|--------|--------|-------|
| Admin | `admin@ecommerce.com` | `Admin@123` |
| Cliente | `customer@ecommerce.com` | `Customer@123` |

Para derrubar tudo: `docker compose down`. Para apagar também os dados do banco: `docker compose down -v`.

### Opção 2 — Desenvolvimento local

**Backend**

Você precisa de Java 21. PostgreSQL e Redis podem subir pelo compose de desenvolvimento que existe dentro de `ecommerce-api/` (esse expõe as portas 5432 e 6379 para uso local):

```bash
cd ecommerce-api
docker compose up -d postgres redis
./mvnw spring-boot:run          # Windows: .\mvnw.cmd spring-boot:run
```

Com a API no ar:

- API: <http://localhost:8080>
- Swagger UI: <http://localhost:8080/swagger-ui.html>
- Health check: <http://localhost:8080/actuator/health>

Se não quiser subir o Redis, rode com cache em memória:

```powershell
$env:CACHE_TYPE="simple"; .\mvnw.cmd spring-boot:run
```

Nesse modo o profile padrão usa valores de desenvolvimento (inclusive segredos de exemplo). O profile de produção é ativado com `SPRING_PROFILES_ACTIVE=prod` e exige que as variáveis obrigatórias estejam definidas; sem elas a aplicação não inicia.

**Frontend**

Precisa de Node.js 24+.

```bash
cd frontend
npm install
npm start
```

Acesse <http://localhost:4200>. Em desenvolvimento o frontend usa `environment.ts`, com a API em `http://localhost:8080/api/v1`, e o backend aceita chamadas dessa origem via `CORS_ALLOWED_ORIGINS`. No build de produção o Angular substitui por `environment.prod.ts`, que aponta para `/api/v1` (same-origin através do proxy do Nginx).

### Opção 3 — Imagens publicadas no GHCR

Cada push no `main` e cada tag `v*.*.*` publica as imagens da API e do frontend no GitHub Container Registry, com SBOM SPDX e provenance SLSA anexados. Para rodar exatamente o que foi publicado:

```bash
export IMAGE_TAG=sha-<commit>   # ou latest / 1.2.3 / edge
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-build
```

As tags disponíveis, a verificação de integridade (`gh attestation verify`), o deploy em VPS e o rollback estão em [`docs/DEPLOY.md`](docs/DEPLOY.md).

### Variáveis de ambiente

As principais estão no `.env.example`:

| Variável | Para que serve |
|----------|----------------|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Credenciais do banco usadas pelo compose |
| `REDIS_PASSWORD` | Senha do Redis |
| `MFA_ENCRYPTION_KEY` | Chave AES-256 (Base64 de 32 bytes, `openssl rand -base64 32`) que cifra os segredos TOTP em repouso; obrigatória no profile `prod` |
| `JWT_PRIVATE_KEY` | Chave privada RSA (PKCS#8, Base64 ou PEM) usada para assinar os access tokens com RS256 (obrigatória em produção) |
| `JWT_KEY_ID`, `JWT_PREVIOUS_PRIVATE_KEY`, `JWT_PREVIOUS_KEY_ID` | `kid` ativo e chave anterior opcional para rotação publicada no JWKS |
| `JWT_EXPIRATION_MS` | Validade do access token (padrão 15 min) |
| `JWT_REFRESH_EXPIRATION_MS` | Validade do refresh token (padrão 7 dias) |
| `COOKIE_SECURE` | Flag `Secure` do cookie de refresh (`true` no override de produção; `false` só no compose local HTTP) |
| `CORS_ALLOWED_ORIGINS` | Origens permitidas, separadas por vírgula (obrigatória em produção; `*` é rejeitado) |
| `RATE_LIMIT_ENABLED`, `AUTH_RATE_LIMIT` | Rate limit por IP nos endpoints de autenticação (padrão: 20 req/min) |
| `RATE_LIMIT_BACKEND` | Backend do rate limit: `redis` (Bucket4j distribuído, padrão em prod) ou `memory` |
| `SEED_ENABLED` | Cria os dados de demonstração; padrão `false` no compose e no profile `prod` (opt-in para demo local) |
| `SWAGGER_ENABLED` | Expõe Swagger/OpenAPI no profile `prod` (padrão `false`) |
| `METRICS_SCRAPE_ENABLED` | Expõe `/actuator/prometheus` sem autenticação para o Prometheus (opt-in, usado só no compose de observabilidade) |
| `WEB_PORT` | Porta pública do frontend no compose (padrão `8080`) |
| `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD`, `GRAFANA_PORT`, `ALERTMANAGER_PORT` | Acesso e portas locais (bind em `127.0.0.1`) do Grafana e do Alertmanager; senha obrigatória |
| `IMAGE_PREFIX`, `IMAGE_TAG` | Prefixo e tag das imagens usados pelo `docker-compose.prod.yml` |

## Endpoints principais

Legenda: público, autenticado (Bearer) ou admin.

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `GET` | `/api/v1/auth/csrf` | público | Bootstrap do cookie CSRF (`XSRF-TOKEN`) para mutações |
| `POST` | `/api/v1/auth/register` | público | Cria conta de cliente e inicia a sessão |
| `POST` | `/api/v1/auth/login` | público | Autentica e inicia a sessão (ou devolve `202` com desafio MFA) |
| `POST` | `/api/v1/auth/refresh` | cookie | Gera novo access token e rotaciona o refresh token |
| `POST` | `/api/v1/auth/logout` | cookie | Revoga a sessão e limpa o cookie |
| `GET` | `/.well-known/jwks.json` | público | Chaves públicas RS256 (JWKS) para validação externa |
| `POST` | `/api/v1/auth/mfa/enroll`, `/api/v1/auth/mfa/confirm` | admin | Inicia e ativa o MFA (TOTP) do administrador |
| `GET` | `/api/v1/auth/mfa/status` | admin | Informa se o MFA está ativo para o administrador |
| `POST` | `/api/v1/auth/mfa/disable` | admin | Desativa o MFA (exige senha atual e código TOTP recente) |
| `POST` | `/api/v1/auth/mfa/verify` | token de desafio | Conclui o login com o segundo fator |
| `GET` | `/api/v1/categories`, `/api/v1/categories/{id}` | público | Consulta categorias |
| `POST/PUT/DELETE` | `/api/v1/categories/**` | admin | Gerencia categorias |
| `GET` | `/api/v1/products` | público | Busca paginada (`name`, `categoryId`, `page`, `size`, `sort`) |
| `GET` | `/api/v1/products/{id}` | público | Detalhe de produto |
| `GET` | `/api/v1/products/stats` | admin | Estatísticas de estoque |
| `POST/PUT/DELETE` | `/api/v1/products/**` | admin | Gerencia produtos |
| `GET/POST/PUT/DELETE` | `/api/v1/cart/**` | autenticado | Carrinho do usuário |
| `POST/GET` | `/api/v1/orders/**` | autenticado | Checkout, listagem, detalhe e pagamento simulado |
| `PATCH` | `/api/v1/orders/{id}/status` | admin | Atualiza status do pedido |
| `GET` | `/actuator/health` | público | Health check |
| `GET` | `/actuator/prometheus` | admin | Métricas da aplicação |

Exemplos de requisição com `curl` estão no [`ecommerce-api/README.md`](ecommerce-api/README.md).

## Testes

Backend:

```bash
cd ecommerce-api
./mvnw -B verify
```

Isso compila, roda os testes e gera o relatório de cobertura do JaCoCo em `target/site/jacoco/`. O `verify` também aplica um **gate de cobertura** mínimo (70% linhas, 40% branches e 60% métodos), falhando o build se o limite não for atingido. A suíte cobre os services (produto, categoria, pedido, refresh token, JWT, MFA/TOTP), o fluxo completo de compra (incluindo carrinho), cifragem do segredo TOTP, rate limit Redis/Bucket4j, concorrência na rotação de refresh tokens e cenários de segurança com MockMvc: 401/403 em JSON, headers, CORS, CSRF (bootstrap, rejeição sem token e token divergente), cookies, rotação e reuso de refresh token, RBAC, validação de senha, fluxo MFA (enroll → confirm → login 202 → verify → auditoria), desativação de MFA e rate limiting. O teste com PostgreSQL real via Testcontainers é pulado automaticamente se o Docker não estiver disponível.

Frontend:

```bash
cd frontend
npm run format:check
npm run build
npm test -- --watch=false
```

Os testes unitários usam **Vitest + jsdom com cobertura V8** e aplicam **gate de cobertura** no `angular.json` (85% statements, 80% branches, 80% functions e 85% lines), cobrindo stores, guards, interceptor, serviços, utils, shared components e páginas principais (incluindo o desafio MFA no login e a tela administrativa de MFA). O relatório fica em `frontend/coverage/`. A formatação é verificada com **Prettier** (`npm run format:check`).

Jornadas críticas são validadas com **Playwright** contra a stack completa (Nginx + API + PostgreSQL + Redis). Para rodar localmente:

```bash
# Na raiz do repositório, com o .env configurado:
docker compose up -d --build

# Em outro terminal:
cd frontend
npm ci
npx playwright install chromium
npm run test:e2e
```

Os testes E2E ficam em `frontend/e2e/` e cobrem cadastro/login/logout, preservação de rota protegida, restauração de sessão e expiração do refresh token, catálogo (busca, filtro, ordenação e detalhe), carrinho/checkout/pagamento e CRUD de produtos no painel admin, incluindo bloqueio de cliente em rota administrativa.

## Observabilidade

### Logs estruturados

No profile `prod` a API emite **logs em JSON** (um objeto por linha) via `logback-spring.xml` + `logstash-logback-encoder`, incluindo `@timestamp`, `level`, `logger`, `message` e o `requestId` de correlação (o mesmo `X-Request-Id` devolvido nas respostas e nos erros). Isso facilita a coleta por Loki, Elasticsearch ou CloudWatch. Em desenvolvimento a saída permanece legível no console.

### Health checks (liveness/readiness)

O Actuator expõe os probes:

- `GET /actuator/health` — estado geral (sem detalhes);
- `GET /actuator/health/liveness` — processo vivo;
- `GET /actuator/health/readiness` — pronto para atender (considera banco e Redis).

O `docker-compose.yml` usa o readiness no healthcheck da API e o Nginx só sobe depois que a API fica saudável.

### Métricas com Prometheus e Grafana

As métricas Micrometer são expostas em `GET /actuator/prometheus` (por padrão restrito a `ADMIN`). Para subir a stack de observabilidade local:

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d
```

O override ativa `METRICS_SCRAPE_ENABLED=true` (o endpoint de métricas fica acessível **apenas na rede interna**; o Nginx continua bloqueando `/actuator/` externamente) e adiciona, com portas publicadas somente em `127.0.0.1`:

- **Prometheus** raspando o endpoint `/actuator/prometheus` do serviço `api` (porta 8080) a cada 15s;
- **Alertmanager** em <http://localhost:9093>, recebendo as regras de alerta do Prometheus (`ApiDown`, `HighAuthFailureRate`, `High5xxRate`, `HighLatency`, `HighHeapUsage`);
- **Grafana** em <http://localhost:3000>, com credenciais definidas por `GRAFANA_ADMIN_USER`/`GRAFANA_ADMIN_PASSWORD` no `.env` (senha obrigatória, sem default `admin`), datasources (Prometheus e Alertmanager) e o dashboard *E-commerce API* já provisionados.

Métricas de negócio expostas: `ecommerce_orders_created_total`, `ecommerce_payments_processed_total`, `ecommerce_orders_status_changes_total` (com rótulos `from`/`to`) e `ecommerce_auth_attempts_total` (com rótulo `result`).

Por padrão o Alertmanager usa um receiver vazio (os alertas apenas aparecem na UI). Para notificações reais (webhook), veja o exemplo e as instruções em [`observability/README.md`](observability/README.md).

## CI e segurança

Os workflows ficam em `.github/workflows/`:

- `ci.yml`: roda backend (`./mvnw -B verify` com testes, gate de cobertura JaCoCo e upload dos relatórios), frontend (`npm ci`, verificação de formatação com Prettier, build, testes unitários com gate de cobertura e upload do relatório), build das duas imagens Docker e um job **E2E** que sobe a stack completa com Docker Compose, executa o Playwright no Chromium e publica relatórios, traces e logs da stack em caso de falha.
- `release.yml`: publica as imagens da API e do frontend no GHCR com tags `edge`, `latest`, `X.Y.Z` e `sha-<commit>`, anexa SBOM SPDX e provenance SLSA, assina cada imagem com **cosign (keyless)**, roda um smoke test com as imagens publicadas e oferece um job de deploy manual via SSH (habilitado por `DEPLOY_ENABLED`).
- `security.yml`: CodeQL (Java e TypeScript), Trivy no repositório e nas imagens, Gitleaks para procurar segredos no histórico, dependency review em pull requests e um job **DAST** que sobe a stack e roda o **OWASP ZAP baseline** contra ela.
- `dependabot.yml`: atualizações semanais de Maven, npm, GitHub Actions, imagens Docker e arquivos Compose.

Além disso, a aplicação aplica rate limit nos endpoints de autenticação (em memória em dev ou **distribuído via Redis/Bucket4j** em produção), valida CORS por allowlist, protege mutações com CSRF double-submit (`XSRF-TOKEN` + `X-XSRF-TOKEN`), envia headers de segurança (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), usa BCrypt com custo 12, valida os DTOs de entrada, evita dados controlados pelo cliente em logs de segurança e devolve erros padronizados com um `requestId` para correlação de logs. O detalhamento está em [`docs/SECURITY.md`](docs/SECURITY.md).

## Licença

MIT — veja o arquivo [LICENSE](LICENSE).

As decisões de arquitetura e segurança mais relevantes estão registradas em [`docs/ADR.md`](docs/ADR.md).
