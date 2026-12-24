# Documento de Segurança

Este documento descreve o modelo de ameaças, os controles de segurança implementados de ponta a ponta e as limitações conhecidas do projeto. O objetivo é demonstrar, de forma prática, como decisões de segurança foram aplicadas no backend, no frontend, na infraestrutura e na pipeline de CI.

Ao final, os controles são mapeados contra os padrões OWASP vigentes: **Top 10 (2025)** (web), **API Security Top 10 (2023)** (API) e **ASVS 5.0** (autoavaliação por capítulo).

---

## 1. Modelo de ameaças (resumo)

### Ativos protegidos

| Ativo | Impacto se comprometido |
|-------|--------------------------|
| Credenciais dos usuários (senhas) | Sequestro de conta, reutilização de senha em outros serviços |
| Sessões (access e refresh tokens) | Acesso não autorizado em nome do usuário |
| Contas administrativas | Alteração/exclusão de catálogo, mudança de status de pedidos, acesso a métricas |
| Dados de pedidos e carrinho | Exposição de dados pessoais e histórico de compras |
| Segredos de infraestrutura (JWT, banco, Redis) | Forja de tokens, acesso direto aos dados |
| Disponibilidade da API | Indisponibilidade da loja, custo de recursos |

### Atores e fronteiras de confiança

- **Usuário anônimo na internet** — acessa catálogo público e endpoints de autenticação.
- **Usuário autenticado (`CUSTOMER`)** — acessa apenas seus próprios dados de carrinho e pedidos.
- **Administrador (`ADMIN`)** — gerencia catálogo, pedidos e métricas.
- **Atacante oportunista / automatizado** — força bruta, credential stuffing, varredura de segredos e dependências vulneráveis.
- **Atacante com execução de JavaScript no navegador (XSS)** — alvo clássico de roubo de tokens em `localStorage`.

Fronteiras: navegador → Nginx (edge) → API → PostgreSQL/Redis (rede interna). A API e os dados jamais são expostos diretamente na composição de produção.

### Principais ameaças e mitigações

| Ameaça | Mitigação implementada |
|--------|------------------------|
| Roubo de token via XSS | Access token somente em memória; refresh token em cookie `HttpOnly` + `SameSite=Strict`; CSP restritiva |
| CSRF em endpoints com cookies e mutações | Proteção double-submit do Spring Security: cookie `XSRF-TOKEN` legível por JS + header `X-XSRF-TOKEN` obrigatório em todo método não seguro (inclusive `/api/v1/auth/**`); refresh token em cookie `HttpOnly` + `SameSite=Strict` restrito a `/api/v1/auth`; CORS com allowlist explícita |
| Força bruta / credential stuffing | Rate limiting por IP em `/api/v1/auth/**` (429 + `Retry-After`); mensagem genérica de credenciais inválidas; BCrypt custo 12; senha mínima de 8 caracteres com letra e número |
| Roubo de senha de administrador | MFA (TOTP) opcional para `ADMIN`: login só conclui com o segundo fator (token de desafio de 5 min); segredo cifrado em repouso (AES-256-GCM); anti-replay do mesmo código/passo |
| Forja de logs (log injection) | Logs de segurança não registram URI nem IP/`X-Forwarded-For` controlados pelo cliente; usam apenas o `requestId` validado (`UUID` ou `[A-Za-z0-9-]{8,64}`) no MDC |
| Reuso de refresh token roubado | Rotação a cada refresh com `UPDATE` condicional atômico + detecção de reuso: reapresentar token revogado (inclusive em corrida) revoga **todas** as sessões do usuário |
| Sequestro de sessão de longa duração | Access token de 15 minutos; refresh token com validade de 7 dias, revogável no logout |
| Escalada de privilégios (IDOR/BOLA) | Verificação de propriedade em pedidos/carrinho + RBAC (`@PreAuthorize` e regras no `SecurityFilterChain`) |
| Processamento duplicado / venda concorrente | `@Version` (optimistic locking) em `Product` (estoque) e `Order` (pedido); eviction de cache de catálogo após checkout/status |
| Exposição de segredos e endpoints internos | Profile `prod` falha sem segredos (inclui `MFA_ENCRYPTION_KEY`); Swagger e seed desligados por padrão; Actuator restrito a `ADMIN` e bloqueado no Nginx; `.env` fora do Git; Gitleaks na CI |
| Vazamento de informações em erros | `ApiError` padronizado com mensagens genéricas, sem stacktrace; `server.error.include-*: never`; health sem detalhes |
| DoS / abuso de payload e paginação | `max-page-size: 100`, limites `@Size`/`@Max` nos DTOs, `client_max_body_size 1m` no Nginx, `max` de itens no carrinho |
| Injeção (SQL/JPQL) | Spring Data JPA com queries parametrizadas; ordenação inválida rejeitada com 400 |
| Dependências vulneráveis | Dependabot + CodeQL + Trivy (fs e imagens) + dependency review em PRs |
| Container comprometido | Usuários non-root, imagens enxutas, rede interna sem portas públicas para banco/cache, Redis com senha |

---

## 2. Controles implementados

### 2.1 Backend (`ecommerce-api`)

#### Autenticação e sessão

- **Access token JWT** assinado com **RS256** (RSA, `Nimbus JOSE+JWT 10.11`), com `iss`, `jti`, `sub`, `roles`, `iat`, `exp` e `kid` no header. Validade padrão de **15 minutos** (`JWT_EXPIRATION_MS`). A validação aceita apenas JWS assinados com RS256 (algoritmos diferentes e JWE são rejeitados) e verifica a assinatura (pela chave pública indicada pelo `kid`), o `iss` e a expiração.
- **JWKS e rotação de chaves**: as chaves públicas (ativa e anterior, durante a rotação) são expostas em `/.well-known/jwks.json`. A chave privada ativa vem de `JWT_PRIVATE_KEY` (PKCS#8, Base64 ou PEM); a anterior, opcional, de `JWT_PREVIOUS_PRIVATE_KEY` — tokens por ela assinados seguem válidos até expirarem. Em dev/teste, sem chave configurada, uma chave efêmera é gerada no startup.
- **Refresh token opaco**: 256 bits de aleatoriedade criptográfica (`SecureRandom`), armazenado no banco **apenas como hash SHA-256** (`refresh_tokens`, migration `V3__refresh_tokens.sql`). O valor bruto existe somente no cookie do cliente.
- **Rotação e detecção de reuso**: `POST /api/v1/auth/refresh` revoga o token apresentado com um `UPDATE` condicional atômico (`revoked_at IS NULL`) e emite um novo par; se o `UPDATE` não afetar linhas para um token existente (corrida/reuso), todas as sessões ativas do usuário são revogadas. Teste de concorrência com duas threads garante apenas uma rotação válida.
- **Logout**: `POST /api/v1/auth/logout` revoga o refresh token no servidor e limpa o cookie (`Max-Age=0`).
- **Cookie de refresh**: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, `Secure` configurável (`COOKIE_SECURE`, default `true` no profile `prod` e no override de produção).
- **Proteção CSRF (double-submit)**: `CsrfFilter` habilitado com `CookieCsrfTokenRepository.withHttpOnlyFalse()` e `CsrfTokenRequestAttributeHandler`. O cookie `XSRF-TOKEN` (`SameSite=Strict`, `Secure` conforme `COOKIE_SECURE`, `Path=/`) é materializado por `GET /api/v1/auth/csrf` e comparado em tempo constante com o header `X-XSRF-TOKEN` em todos os métodos não seguros (POST/PUT/PATCH/DELETE), incluindo login, cadastro, refresh, logout e MFA. O endpoint de bootstrap é isento do rate limit de autenticação e o header é permitido no CORS.
- **Limpeza periódica** de tokens expirados via job agendado (`@Scheduled`).
- **Senhas**: BCrypt com custo 12; nunca retornadas nas respostas; política de senha no cadastro (8–100 caracteres, ao menos uma letra e um número).
- **Enumeração de usuários**: login retorna a mesma mensagem genérica para e-mail inexistente ou senha incorreta.
- **MFA (TOTP) para administradores**:
  - `POST /api/v1/auth/mfa/enroll` (gera segredo base32 + URI `otpauth://` e cifra o segredo no banco), `POST /api/v1/auth/mfa/confirm`, `GET /api/v1/auth/mfa/status` e `POST /api/v1/auth/mfa/disable` (exige senha atual e código TOTP recente), todos restritos a `ADMIN`;
  - com MFA habilitado, o login devolve `202` com um token de desafio curto (5 min, claim `mfa_pending`) em vez das credenciais; o segundo fator é validado em `POST /api/v1/auth/mfa/verify`;
  - TOTP segue o RFC 6238 (HMAC-SHA1, 6 dígitos, janela de 30s com tolerância ±1) e a comparação é em tempo constante;
  - **segredo cifrado em repouso** com AES-256-GCM (`TotpSecretCipher`, prefixo `enc:v1:`; valores legados em texto puro ainda são lidos e recifrados no próximo enroll); a chave `MFA_ENCRYPTION_KEY` (Base64 de 32 bytes) é obrigatória no profile `prod`; em dev/teste é gerada uma chave efêmera com aviso;
  - **anti-replay**: o último passo de tempo aceito é persistido em `users.totp_last_used_step` com `UPDATE` condicional (`totp_last_used_step IS NULL OR < :step`), impedindo reutilizar o mesmo código dentro da janela de 90s mesmo com requisições concorrentes;
  - tokens de desafio não funcionam como access token.
- **Trilha de auditoria persistente**: eventos de segurança (login sucesso/falha, refresh, cadastro/confirmação/verificação de MFA, falha de desativação e MFA desativado) são gravados na tabela `audit_log` via `AuditLogService` em transação `REQUIRES_NEW`, sobrevivendo a rollbacks do fluxo de negócio.

#### Autorização

- `SecurityFilterChain` stateless (`SessionCreationPolicy.STATELESS`) com:
  - público: `/api/v1/auth/**` (exceto os endpoints administrativos de MFA), catálogo (`GET /api/v1/products/**`, `/api/v1/categories/**`), JWKS, Swagger, `/actuator/health`, `/error`;
  - `ADMIN`: `/actuator/**` (exceto health), `GET /api/v1/products/stats`, CRUD de produtos e categorias, mudança de status de pedido e gerenciamento de MFA (`/api/v1/auth/mfa/enroll`, `confirm`, `disable` e `GET /api/v1/auth/mfa/status`);
  - autenticado: carrinho e pedidos, com verificação de propriedade na camada de serviço.
- `@EnableMethodSecurity` + `@PreAuthorize("hasRole('ADMIN')")` como segunda camada de defesa.
- **CORS**: allowlist explícita via `CORS_ALLOWED_ORIGINS`; o valor `*` é rejeitado no startup (incompatível com `allowCredentials`).
- **Concorrência e cache**: `@Version` em `Product` e em `Order` (migration `V5`) impede venda duplicada de estoque e processamento concorrente do mesmo pedido; `OrderService.checkout` e `updateStatus` evictam os caches `products`/`product` com `@CacheEvict` para não servir estoque desatualizado.

#### Proteção de entrada e respostas de erro

- Bean Validation em todos os DTOs de entrada (tamanhos máximos, faixas numéricas, formato de e-mail, política de senha, quantidade máxima no carrinho).
- `spring.data.web.pageable.max-page-size: 100`; propriedade de ordenação inválida retorna `400`.
- `GlobalExceptionHandler` centraliza as respostas no formato `ApiError`: `timestamp`, `status`, `error`, `message`, `path`, `fieldErrors`, `requestId`. Exceções não tratadas retornam mensagem genérica e são registradas no log do servidor.
- `AuthenticationEntryPoint` e `AccessDeniedHandler` próprios retornam **401/403 em JSON** (sem HTML nem stacktrace).
- `server.error.include-message/stacktrace/binding-errors: never`.

#### Headers de segurança

- `SecurityHeadersFilter`: CSP `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` para `/api/**`; CSP compatível com Swagger UI para a documentação.
- Spring Security: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restritiva, HSTS (`max-age=31536000; includeSubDomains`).

#### Rate limiting e correlação

- `AuthRateLimitFilter`: janela deslizante de 60 segundos por IP em `/api/v1/auth/**`, configurável (`AUTH_RATE_LIMIT`, `RATE_LIMIT_ENABLED`). Excesso retorna `429` com `Retry-After` e corpo `ApiError`. O IP confiável só usa `X-Forwarded-For` quando `TRUST_FORWARDED_FOR=true` (habilitado no profile `prod` atrás do Nginx, que sobrescreve o header). O algoritmo é delegado a um `RateLimiter` selecionado por `RATE_LIMIT_BACKEND`:
  - `memory` (padrão em dev/teste): janela deslizante em memória, por instância;
  - `redis` (padrão no profile `prod`): token bucket do **Bucket4j** persistido no Redis (Lettuce, com CAS e TTL), compartilhando o orçamento entre réplicas.
- `RequestIdFilter`: reutiliza `X-Request-Id` quando seguro (`[A-Za-z0-9-]{8,64}`) ou gera um UUID; devolve no header, no MDC (logs) e no campo `requestId` dos erros.
- **Sanitização de logs**: mensagens de log de segurança (rate limit, violação de integridade, exceções não tratadas) não interpolam URI nem IP controlados pelo cliente; registram apenas o `requestId` validado, evitando injeção/forja de linhas de log.

#### Observabilidade e configuração

- Spring Boot Actuator com `health` (detalhes ocultos, incluindo os probes `liveness` e `readiness`), `info` e `prometheus`; demais endpoints não expostos e todos (exceto `health/**`) exigem `ADMIN`.
- **Logs estruturados**: no profile `prod`, `logback-spring.xml` + `logstash-logback-encoder` emitem logs em JSON (um objeto por linha) com `@timestamp`, `level`, `logger`, `message` e o `requestId` do MDC — o mesmo valor devolvido no header `X-Request-Id` e nos erros, permitindo correlacionar logs e respostas.
- **Scraping opt-in**: `/actuator/prometheus` é `ADMIN` por padrão; só é exposto sem autenticação quando `METRICS_SCRAPE_ENABLED=true`, usado exclusivamente no compose de observabilidade (a API não tem porta publicada e o Nginx bloqueia `/actuator/` externamente).
- `MetricsEventListener`: contadores Micrometer para pedidos criados, pagamentos processados, mudanças de status e tentativas de autenticação (sucesso/falha).
- Profile `prod` (`application-prod.yml`): exige `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST`, `JWT_PRIVATE_KEY`, `MFA_ENCRYPTION_KEY` e `CORS_ALLOWED_ORIGINS` por variável de ambiente (sem defaults inseguros); `COOKIE_SECURE=true` por padrão; Swagger e seed desabilitados por padrão.
- Flyway gerencia o schema; Hibernate apenas valida (`ddl-auto: validate`).

### 2.2 Frontend (`frontend`)

- **Access token apenas em memória** no `AuthStore` (NgRx Signals). O `localStorage` guarda somente nome, e-mail e papel (`vnm.user`).
- **Sessão restaurada via cookie `HttpOnly`**: `provideAppInitializer` chama `AuthStore.restore()`, que busca `GET /auth/csrf` (garantindo o cookie `XSRF-TOKEN`) e só então executa `/auth/refresh`, antes do roteador avaliar os guards.
- **Interceptor funcional**:
  - anexa `Authorization: Bearer` às chamadas da API, exceto nos endpoints públicos de `/auth/**` e em `/auth/mfa/verify` (desafio de login); os endpoints administrativos de MFA (`/auth/mfa/enroll`, `confirm`, `status`, `disable`) recebem o Bearer;
  - em métodos que mutam estado (POST/PUT/PATCH/DELETE), lê o cookie `XSRF-TOKEN` e envia `X-XSRF-TOKEN` com `withCredentials: true` (inclusive para `/auth/**` e em dev cross-port);
  - em `401`, faz refresh **single-flight** (requisições concorrentes compartilham a mesma chamada) e repete a requisição original uma única vez (`AUTH_RETRY` evita loops);
  - se o refresh falhar, limpa a sessão local e redireciona para `/entrar?expired=1`;
  - não aplica retry de refresh nos endpoints `/auth/**`.
- **`withCredentials: true`** nas chamadas de autenticação para enviar/receber os cookies de refresh e CSRF.
- **MFA na interface**: o login trata a resposta `202` (`MfaRequiredResponse`), exibe o formulário de código TOTP de 6 dígitos (`AuthStore.verifyMfa`) e permite voltar ao login; o painel administrativo (`/admin/mfa`) consulta o status, inicia o cadastro (mostra segredo/URI), confirma com um código e desativa exigindo senha + código.
- **XSS/CSP**: CSP em `index.html` (meta) e no Nginx (header), `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; Angular escapa interpolações por padrão; nenhum uso de `bypassSecurityTrust*`.
- **Validação de cadastro** alinhada ao backend (senha 8–100, letra + número); tradução das novas mensagens de erro (inclusive 429 e sessão expirada).
- **Proxy same-origin em produção**: `environment.prod.ts` usa `apiUrl: '/api/v1'`, servido pelo Nginx — elimina CORS e mantém o cookie como first-party.
- **Qualidade automatizada**: testes unitários (Vitest + cobertura V8 com gate no build) para stores, guards, interceptor, serviços, utils, componentes compartilhados e páginas (incluindo desafio MFA e tela `/admin/mfa`); **Prettier** obrigatório no CI (`npm run format:check`); testes **E2E com Playwright** cobrindo cadastro/login/logout, restauração e expiração de sessão, catálogo, carrinho, checkout, pagamento, CRUD admin e RBAC contra a stack completa em Docker Compose.

### 2.3 Infraestrutura

- `docker-compose.yml` na raiz:
  - `postgres` e `redis` em rede `backend` **interna**, sem portas publicadas; Redis protegido por senha;
  - `api` sem porta publicada, acessível apenas pela rede `edge` via Nginx, usando `SPRING_PROFILES_ACTIVE=prod`, com healthcheck de readiness em `/actuator/health/readiness`; `COOKIE_SECURE` e `SEED_ENABLED` têm defaults fail-safe (`true`/`false`) no override de produção;
  - `web` (Nginx) é o único serviço com porta pública (`WEB_PORT`, default `8080`), com healthcheck próprio e `depends_on` no estado saudável da API.
- `docker-compose.observability.yml`: override que adiciona Prometheus, Alertmanager e Grafana (com datasource e dashboard provisionados) e ativa `METRICS_SCRAPE_ENABLED=true` na API, expondo as métricas apenas na rede interna. Grafana e Alertmanager publicam portas **somente em `127.0.0.1`** e o Grafana exige `GRAFANA_ADMIN_PASSWORD` (sem default `admin/admin`).
- `frontend/nginx.conf`: headers de segurança (CSP com `frame-ancestors 'none'`, HSTS, `X-Frame-Options`, `Permissions-Policy`, `COOP`, `CORP`), `server_tokens off`, `client_max_body_size 1m`, bloqueio de `/actuator/` com 404, fallback de SPA e proxy `/api/` com `X-Forwarded-For` sobrescrito.
- Imagens executam como **non-root** (`spring` no backend; `USER 101:101` explícito no frontend). O build aplica patches de SO (`apt-get upgrade` na base `eclipse-temurin:21-jre-noble` e `apk upgrade --no-cache` na `nginx-unprivileged:1.31-alpine`) para reduzir CVEs de pacotes do sistema apontadas pelo Trivy.
- `.env.example` documenta todas as variáveis (com `SEED_ENABLED=false` e `MFA_ENCRYPTION_KEY`/`GRAFANA_ADMIN_PASSWORD` sem default); `.env` está no `.gitignore`; os composes falham com mensagem clara se `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_PRIVATE_KEY` ou `MFA_ENCRYPTION_KEY` não forem definidos (e o de observabilidade exige `GRAFANA_ADMIN_PASSWORD`).
- Imagens alinhadas ao runtime: o Dockerfile da API compila e executa com Java 21 (`maven:3-eclipse-temurin-21` / `eclipse-temurin:21-jre`), assim como o CI.
- Nenhum segredo real é versionado; placeholders de desenvolvimento/teste estão isolados no `.gitleaks.toml`.

### 2.4 CI/CD e cadeia de suprimentos

- `.github/workflows/ci.yml`: build + testes do backend (com Testcontainers e gate de cobertura JaCoCo), formatação (Prettier), build + testes unitários do frontend (com gate de cobertura V8), build das duas imagens Docker e job **E2E (Playwright)** subindo a stack real via Docker Compose (Nginx → API → PostgreSQL/Redis), validando também CSRF, cookies `HttpOnly`, refresh de sessão e RBAC de ponta a ponta; relatórios, traces e logs são publicados como artefatos. O workflow duplicado em `ecommerce-api/.github` foi removido e os uploads usam `actions/upload-artifact@v7`.
- `.github/workflows/security.yml`:
  - **CodeQL** com queries `security-extended` para `java-kotlin` (build manual) e `javascript-typescript`;
  - **Trivy** para filesystem/misconfig/segredos e para as imagens da API e do frontend, com SARIF enviado ao GitHub Code Scanning;
  - **Gitleaks** para detecção de segredos no histórico;
  - **dependency-review-action** em pull requests, falhando em vulnerabilidades `high` ou superiores;
  - **DAST (OWASP ZAP baseline)**: sobe a stack via Docker Compose e roda o `zap-baseline.py` contra o Nginx (config em `zap/zap.conf`), publicando relatórios HTML/Markdown/JSON como artefato; roda em push no `main`, no agendamento semanal e manualmente (não em PRs).
- `.github/workflows/release.yml`: publica as imagens no GHCR com tags imutáveis (`sha-<commit>`, `X.Y.Z`) e móveis (`edge`, `latest`), anexa **SBOM SPDX** (artefato + attestation), **provenance SLSA** (`mode=max`) e assina cada imagem com **cosign (keyless)**, executa um **smoke test** subindo a stack com as imagens publicadas e oferece deploy manual via SSH, restrito ao environment `production` e à variável `DEPLOY_ENABLED`. O processo e o rollback estão em [`docs/DEPLOY.md`](DEPLOY.md).
- Workflows com `permissions` mínimas e `concurrency` no CI e no release.
- **Dependabot** semanal para Maven, npm, GitHub Actions, imagens Docker e arquivos Compose, com agrupamento de minor/patch.

### 2.5 Alerting (Prometheus + Alertmanager)

- **Regras de alerta** (`observability/prometheus/alert_rules.yml`), avaliadas pelo Prometheus e encaminhadas ao Alertmanager:
  - `ApiDown` (crítico): instância da API sem responder por mais de 1 minuto (`up == 0`);
  - `HighAuthFailureRate` (atenção): taxa de falhas de login acima do limiar — indicador de força bruta/credential stuffing (`ecommerce_auth_attempts_total{result="failure"}`);
  - `High5xxRate` (crítico): taxa de respostas 5xx acima do limiar;
  - `HighLatency` (atenção): latência p95 da API acima de 1s (`http_server_requests_seconds`);
  - `HighHeapUsage` (atenção): uso de heap da JVM acima de 90%.
- **Alertmanager** (`observability/prometheus/alertmanager.yml`): agrupamento de alertas por `alertname`/`severity`, `group_wait`/`group_interval`/`repeat_interval`; inibição global de `warning` enquanto houver `critical` ativo (`source_matchers`/`target_matchers`); receiver `default` vazio (alertas apenas na UI em `http://localhost:9093`, publicada só em `127.0.0.1`). Para notificações reais há o exemplo pronto [`observability/prometheus/alertmanager.webhook.example.yml`](../observability/prometheus/alertmanager.webhook.example.yml) (webhook com `send_resolved: true`) e exemplos comentados de Slack/e-mail; o Alertmanager não expande variáveis de ambiente no YAML, então a URL/credencial deve ir no arquivo carregado. As instruções estão em [`observability/README.md`](../observability/README.md).
- No compose de observabilidade, Prometheus, Alertmanager e Grafana sobem juntos; Grafana e Alertmanager publicam portas apenas em `127.0.0.1`, o Grafana exige `GRAFANA_ADMIN_PASSWORD` e recebe um datasource adicional apontando para o Alertmanager.

---

## 3. Mapeamento com OWASP Top 10 (2025)

Em relação à edição 2021, o Top 10 2025 **removeu o SSRF do ranking** (absorvido pelo A01 Broken Access Control) e introduziu **duas categorias novas** — **A03 Software Supply Chain Failures** (expansão do antigo "Vulnerable and Outdated Components") e **A10 Mishandling of Exceptional Conditions** — além de renomear A07 (agora apenas "Authentication Failures") e A09 (agora "Logging & **Alerting**" Failures). O projeto já endereça as categorias novas e está mapeado abaixo.

| Categoria 2025 | Como o projeto endereça |
|----------------|--------------------------|
| **A01 Broken Access Control** | RBAC no `SecurityFilterChain` + `@PreAuthorize`; verificação de propriedade em pedidos/carrinho; Actuator restrito a `ADMIN` e bloqueado no Nginx; CORS allowlist; CSRF double-submit em todos os métodos não seguros; 401/403 em JSON; testes de integração de autorização. Inclui o antigo A10 (SSRF): não há chamadas outbound controladas pelo usuário |
| **A02 Security Misconfiguration** | Headers de segurança (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`); Swagger/seed desligados em prod; actuator `show-details: never`; `server_tokens off`; containers non-root; `.env` ignorado; profile `prod` fail-fast sem segredos; CORS allowlist explícita |
| **A03 Software Supply Chain Failures** | Dependabot semanal; dependency review em PRs (falha em `high`+); CodeQL; Trivy (filesystem e imagens); Gitleaks no histórico; builds reproduzíveis (Maven Wrapper + `npm ci`); SBOM SPDX; provenance SLSA (`mode=max`); assinatura cosign keyless; tags imutáveis por commit |
| **A04 Cryptographic Failures** | BCrypt custo 12; refresh tokens opacos de 256 bits armazenados apenas como hash SHA-256; segredo TOTP cifrado em repouso com AES-256-GCM; access token RS256 com chave privada fora do repositório + JWKS/rotação de chaves; cookie `Secure` em produção; HSTS; segredos fora do repositório |
| **A05 Injection** | Spring Data JPA parametrizado (sem SQL/JPQL dinâmico); Bean Validation nos DTOs; ordenação validada (400); CSP restritiva no frontend; sem `bypassSecurityTrust*` |
| **A06 Insecure Design** | Modelo de ameaças documentado (seção 1); access token curto + refresh com rotação/detecção de reuso; limites de payload/paginação; rate limit no login; mensagens genéricas; fail-fast em `prod` |
| **A07 Authentication Failures** | Política de senha; BCrypt; mensagens genéricas (sem enumeração); rate limiting com `Retry-After`; MFA (TOTP) para `ADMIN` com segredo cifrado e anti-replay; expiração curta do access token; revogação no logout e por reuso atômico |
| **A08 Software or Data Integrity Failures** | CI obrigatória; builds reproduzíveis; imagens publicadas com SBOM SPDX, provenance SLSA e assinatura cosign; dependency review; validações de integridade nos DTOs (Bean Validation) |
| **A09 Security Logging & Alerting Failures** | `requestId` validado em logs e respostas (correlação); logs JSON estruturados; métricas no Prometheus; logs de segurança sem dados controlados pelo cliente (anti log injection); **regras de alerta no Prometheus + Alertmanager** (instância fora, falhas de autenticação, 5xx, latência, memória) — ver seção 2.5 |
| **A10 Mishandling of Exceptional Conditions** | `GlobalExceptionHandler` central com `ApiError` padronizado (sem stacktrace); `AuthenticationEntryPoint`/`AccessDeniedHandler` em 401/403 JSON; `server.error.include-*: never`; exceções não tratadas com mensagem genérica e log no servidor |

---

## 4. Mapeamento com OWASP API Security Top 10 (2023)

Como o coração do projeto é uma API REST (`ecommerce-api`), o **OWASP API Security Top 10 (2023)** é o padrão mais aderente ao contexto. Mapeamento:

| API Risk 2023 | Como o projeto endereça |
|---------------|--------------------------|
| **API1 Broken Object Level Authorization (BOLA)** | Verificação de propriedade em pedidos/carrinho na camada de serviço; testes de integração que tentam acessar recursos de outro usuário |
| **API2 Broken Authentication** | RS256 + JWKS/rotação; refresh opaco com rotação atômica/detecção de reuso; MFA (TOTP) para `ADMIN` com segredo cifrado e anti-replay; rate limit no login; mensagens genéricas; logout com revogação |
| **API3 Broken Object Property Level Authorization** | DTOs de entrada/saída explícitos (sem exposição de campos extras e sem mass assignment); Bean Validation por campo; respostas nunca incluem senha/hash |
| **API4 Unrestricted Resource Consumption** | Rate limit no login (Bucket4j via Redis ou em memória); `max-page-size: 100`; limites `@Size`/`@Max`; `client_max_body_size 1m`; máximo de itens no carrinho |
| **API5 Broken Function Level Authorization (BFLA)** | RBAC no `SecurityFilterChain` + `@PreAuthorize` + `@EnableMethodSecurity`; CRUD admin e mudança de status restritos a `ADMIN`; testes de RBAC |
| **API6 Unrestricted Access to Sensitive Business Flows** | Fluxos sensíveis (checkout/pagamento) exigem autenticação + CSRF; rate limit em `/api/v1/auth/**`; (roadmap: rate limit/anti-bot em fluxos de negócio como checkout) |
| **API7 Server Side Request Forgery** | Não há requisições outbound controladas por entrada do usuário; pagamento é simulado internamente |
| **API8 Security Misconfiguration** | Headers de segurança, CORS allowlist, Swagger/seed desligados, actuator restrito, containers non-root, segredos fora do repositório, `server_tokens off` |
| **API9 Improper Inventory Management** | OpenAPI/Swagger documenta a API; versionamento `/api/v1`; Swagger e seed desligados por padrão em prod; inventário de hosts/portas definido no Compose |
| **API10 Unsafe Consumption of APIs** | Não há consumo de APIs de terceiros (N/A hoje); se adicionado, validar/limitar respostas externas (ver ASVS V1.3.6 — SSRF) |

---

## 5. Autoavaliação ASVS 5.0 (resumo)

O **OWASP ASVS 5.0.0** (maio/2025) reorganizou os requisitos em 14 capítulos funcionais. O projeto adota uma postura equivalente ao **Nível 1** (controles oportunistas/essenciais) e parte do **Nível 2** (defesa em profundidade). A tabela resume a evidência por capítulo; para auditoria formal, recomenda-se rastrear o checklist completo (CSV) com os IDs `v5.0.0-<capítulo>.<seção>.<requisito>`.

| Capítulo ASVS 5.0 | Situação no projeto |
|-------------------|----------------------|
| **V1 Encoding and Sanitization** | Queries parametrizadas (V1.2.4); saída encodada pelo Angular (interpolação segura); sem `eval`/SpEL com input (V1.3.2); sem chamadas outbound → SSRF N/A (V1.3.6) |
| **V2 Validation and Business Logic** | Bean Validation nos DTOs na camada de serviço (V2.2.2); limites de negócio documentados (carrinho, paginação, estoque) |
| **V3 Web Frontend Security** | HSTS (V3.4.1), CORS allowlist (V3.4.2), CSP com `object-src 'none'`/`base-uri` (V3.4.3), `nosniff` (V3.4.4), `Referrer-Policy` (V3.4.5), `frame-ancestors 'none'` (V3.4.6); cookies `Secure`/`HttpOnly`/`SameSite` (V3.3); CSRF double-submit (V3.5.1); COOP/CORP no Nginx |
| **V4 API and Web Service** | `Content-Type` correto nas respostas JSON (V4.1.1); `X-Forwarded-For` confiável apenas atrás do Nginx (V4.1.3) |
| **V5 File Handling** | Sem upload de arquivos (N/A no momento); limite de corpo via `client_max_body_size 1m` |
| **V6 Authentication** | Senha mínima de 8 caracteres (V6.2.1); BCrypt 12; sem "secret questions" (V6.4.2); anti-automação/rate limit (V6.1.1, V6.3.1); MFA TOTP com segredo cifrado e anti-replay (V6.3.3, V6.5); sem enumeração de usuários (V6.3.8 — parcial) |
| **V7 Session Management** | Access token de 15 min + refresh de 7 dias (V7.3.2); novo token no login (V7.2.4); revogação no logout (V7.4.1); rotação atômica e revogação total por reuso/roubo (V7.4.2) |
| **V8 Authorization** | RBAC em função e em dados (V8.1.1); verificação de propriedade em recursos (V8.1.2 — parcial) |
| **V9 Self-contained Tokens** | JWT validado por assinatura (V9.1.1); allowlist de algoritmos RS256, sem `none` (V9.1.2); `kid` resolvido via JWKS confiável, sem `jku`/`x5u` (V9.1.3); validação de `exp`/`iss` (V9.2.1) |
| **V10 OAuth and OIDC** | N/A — autenticação própria (JWT + refresh opaco), sem OAuth/OIDC |
| **V11 Cryptography** | BCrypt custo 12; RS256 RSA 2048+ com chave fora do repositório; segredo TOTP cifrado em repouso com AES-256-GCM (`MFA_ENCRYPTION_KEY`); comparações em tempo constante (TOTP, CSRF, senha) |
| **V12 Secure Communication** | TLS terminado no proxy/load balancer (V12.2); HSTS (V12.1.1 — parcial) |
| **V13 Configuration** | Profile `prod` fail-fast sem segredos (inclui `MFA_ENCRYPTION_KEY`); Swagger/seed desligados; actuator restrito; `.env` fora do Git; containers non-root; Grafana/Alertmanager em loopback com senha obrigatória |
| **V14 Data Protection** | Senhas apenas como hash BCrypt; refresh token apenas como hash SHA-256; segredo TOTP cifrado em repouso (AES-256-GCM); sem dados sensíveis em URL/query (V14.2.1); health sem detalhes |

---

## 6. Limitações conhecidas e roadmap

| Limitação | Risco / contexto | Evolução recomendada |
|-----------|------------------|----------------------|
| Cookies cross-site (front e API em domínios distintos) | Em dev cross-port `localhost` funciona por ser same-site; domínios distintos exigiriam `SameSite=None; Secure`, CORS restrito e cookies de terceiros | Manter same-origin via proxy reverso (como no compose); a proteção CSRF já usa token double-submit dedicado |
| Sem bloqueio de conta por tentativas | Rate limit mitiga, mas não bloqueia usuário específico | Lockout progressivo ou CAPTCHA após N falhas |
| Alertas sem canal de notificação externo por padrão | Alertmanager usa receiver `default` (apenas UI em `127.0.0.1:9093`); há exemplo pronto de webhook em `observability/prometheus/alertmanager.webhook.example.yml` | Configurar o endpoint real (webhook/Slack/e-mail) conforme `observability/README.md` |
| Rate limit só em `/api/v1/auth/**` | Fluxos de negócio (checkout, catálogo) sem anti-bot dedicado | Estender o rate limit/anti-automação a fluxos sensíveis (ASVS V2.4) |
| Seed com credenciais de demonstração | Desabilitado por padrão no compose/produção e no `.env.example`; em dev local o profile padrão ainda cria dados de exemplo | Habilitar só por opt-in (`SEED_ENABLED=true`) em demo; nunca em produção real |
| Recuperação de MFA | Administrador que perder o autenticador não tem fluxo de recuperação pela aplicação (desativação exige senha + código) | Implementar códigos de backup ou recuperação via e-mail/processo administrativo |
| Sem TLS no compose | Esperado em ambiente local | Terminar TLS em proxy/load balancer e manter `COOKIE_SECURE=true` + HSTS |

---

## 7. Como reportar uma vulnerabilidade

Este é um projeto de portfólio/estudo. Caso identifique uma falha, abra uma issue privada ou entre em contato diretamente com o mantenedor antes de qualquer divulgação pública.
