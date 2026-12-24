# 🛒 E-commerce API

API REST de e-commerce desenvolvida com **Java 21** e **Spring Boot 4**, pensada como projeto de portfólio para demonstrar as práticas e tecnologias mais exigidas no mercado backend Java atual.

O projeto é um **monólito modular** com arquitetura em camadas, segurança com access token JWT de curta duração + refresh token rotativo em cookie `HttpOnly`, MFA (TOTP) para administradores, trilha de auditoria persistente, rate limiting no login, persistência com PostgreSQL + Flyway, cache com Redis, documentação interativa com Swagger/OpenAPI, métricas no Prometheus, testes unitários e de integração (H2 e Testcontainers), Docker multi-stage e pipelines de CI e segurança no GitHub Actions.

> 🔐 Modelo de ameaças, controles detalhados e mapeamentos OWASP (Top 10 2025, API Security Top 10 2023 e ASVS 5.0): [`../docs/SECURITY.md`](../docs/SECURITY.md)

---

## 🧱 Tecnologias

| Categoria | Tecnologia |
|-----------|------------|
| Linguagem | Java 21 (Records, Switch Expressions, Text Blocks) |
| Framework | Spring Boot 4.2 / Spring Framework 7 |
| Segurança | Spring Security 7 + JWT de acesso RS256 com JWKS (Nimbus JOSE+JWT 10.11) + refresh tokens opacos com rotação atômica + BCrypt (custo 12) + MFA (TOTP) + trilha de auditoria + rate limiting |
| Persistência | Spring Data JPA / Hibernate 7 |
| Banco de dados | PostgreSQL 17 |
| Migrations | Flyway |
| Cache | Spring Cache + Redis (Lettuce) |
| Documentação | SpringDoc OpenAPI 3 (Swagger UI) |
| Mapeamento | MapStruct 1.6 |
| Boilerplate | Lombok |
| Validação | Jakarta Bean Validation |
| Testes | JUnit 5, Mockito, H2, Testcontainers 2, JaCoCo |
| Observabilidade | Spring Boot Actuator + Micrometer Prometheus |
| Infra | Docker, Docker Compose, GitHub Actions |
| Build | Maven (via Maven Wrapper) |

---

## 🏗️ Arquitetura

Monólito modular organizado por **domínio (feature-based)**, com baixo acoplamento e responsabilidades bem separadas:

```
com.portfolio.ecommerce
├── EcommerceApiApplication
├── config/                 # Segurança, propriedades (JWT/security), OpenAPI, seed de dados
├── common/                 # BaseEntity, exceções, handler global, DTOs de resposta (ApiError + requestId)
├── security/               # Usuários, roles, JWT/JWKS, autenticação, refresh tokens, MFA, auditoria e filtros
│   ├── auth/               # AuthController, AuthService, cookie de refresh
│   ├── audit/              # AuditLog e AuditLogService (trilha persistente)
│   ├── filter/             # RequestIdFilter, SecurityHeadersFilter, AuthRateLimitFilter
│   ├── jwt/                # JwtService, JwksController, rotação de chaves
│   ├── mfa/                # MfaController/Service, TotpService, TotpSecretCipher (AES-256-GCM)
│   ├── ratelimit/          # RateLimiter em memória e Redis/Bucket4j
│   ├── token/              # RefreshToken, repository, service (rotação atômica + detecção de reuso)
│   └── user/
├── observability/          # Métricas de negócio (Micrometer)
├── catalog/                # Catálogo de produtos
│   ├── category/
│   └── product/
├── cart/                   # Carrinho de compras
├── order/                  # Pedidos, itens, status, eventos de domínio
│   └── event/
└── payment/                # Gateway de pagamento simulado
```

Boas práticas aplicadas:

- **Camadas bem definidas**: Controller → Service → Repository, com DTOs separados das entidades JPA.
- **Tratamento global de exceções** com payload de erro consistente (`ApiError`) incluindo `requestId`, validação de campos e sem vazamento de stacktrace.
- **RBAC** (`ADMIN` / `CUSTOMER`) com `@PreAuthorize` e regras no `SecurityFilterChain`.
- **Access token JWT de curta duração** (15 min, com `iss` e `jti`) validado por filtro customizado (`OncePerRequestFilter`), com **JWKS** (`/.well-known/jwks.json`) e rotação de chaves via `kid`/chave anterior.
- **Refresh tokens opacos** (256 bits, hash SHA-256 no banco) em cookie `HttpOnly`/`SameSite=Strict`/`Path=/api/v1/auth`/`Secure` em produção, com **rotação atômica** (`UPDATE` condicional) e **detecção de reuso** (revoga todas as sessões do usuário).
- **MFA (TOTP) para administradores**: enroll/confirm/status/disable, desafio de login com token curto, segredo cifrado em repouso com **AES-256-GCM** (`MFA_ENCRYPTION_KEY`) e **anti-replay** por último passo de tempo aceito (`totp_last_used_step`).
- **Trilha de auditoria persistente** (`audit_log`) para eventos de autenticação e MFA, gravada em transação `REQUIRES_NEW`.
- **Rate limiting** por IP em `/api/v1/auth/**` (HTTP 429 + `Retry-After`) com backend em memória ou distribuído no Redis (Bucket4j) e **CORS com allowlist** explícita (wildcard rejeitado no startup).
- **Headers de segurança** (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, nosniff) e erros 401/403 em JSON.
- **Senhas com BCrypt (custo 12)** e nunca retornadas nas respostas; política de senha no cadastro (8–100 caracteres, letra + número).
- **Concorrência** com `@Version` (optimistic locking) em `Product` (estoque) e `Order` (evita processamento duplicado).
- **Transações** explícitas com `@Transactional`.
- **Cache** de leituras de catálogo com Spring Cache + Redis, com eviction após checkout e mudança de status.
- **Paginação e filtros** com JPA Specifications e `Pageable`.
- **Migrations** versionadas com Flyway (`ddl-auto=validate`).
- **Eventos de domínio** em processo (preparados para evoluir para RabbitMQ/Kafka).
- **Documentação** via anotações OpenAPI + Swagger UI.
- **Testes** em múltiplas camadas, sem depender de Docker local para os testes unitários/integração H2.

---

## ✨ Funcionalidades

- Cadastro e login de usuários com emissão de access token JWT + refresh token em cookie `HttpOnly`
- Renovação de sessão (`POST /api/v1/auth/refresh`) com rotação atômica de refresh token e detecção de reuso
- Logout com revogação do refresh token no servidor
- Perfis `ADMIN` e `CUSTOMER`
- MFA (TOTP) opcional para administradores: cadastro, confirmação, verificação no login, consulta de status e desativação
- Trilha de auditoria persistente de eventos de autenticação e MFA
- Chaves públicas JWKS em `/.well-known/jwks.json` com suporte a rotação de chaves
- CRUD de categorias (admin) e listagem pública
- CRUD de produtos (admin), busca paginada com filtro por categoria e nome
- Carrinho de compras por usuário (adicionar, atualizar quantidade, remover, limpar)
- Checkout: cria pedido, baixa estoque e limpa o carrinho
- Histórico e detalhe de pedidos do usuário
- Pagamento simulado de pedidos pendentes
- Transição de status de pedido com validação de fluxo (admin)
- Reposição de estoque ao cancelar pedido
- Cache de catálogo no Redis com eviction após alterações de estoque/pedido
- Seed automático de usuários e dados de catálogo (opt-in via `SEED_ENABLED`)
- Health check via Actuator e métricas Prometheus (HTTP + negócio) protegidas para `ADMIN`
- Estatísticas de inventário para administradores (`GET /api/v1/products/stats`)
- Profile `prod` fail-fast (sem segredos default), Swagger e seed desligados por padrão e cookies `Secure`

---

## 🚀 Como executar

### Pré-requisitos

- **Java 21** (obrigatório)
- **Docker** e **Docker Compose** (recomendado)
- Não é necessário ter Maven instalado — use o Maven Wrapper (`mvnw`)

### Opção 1 — Tudo com Docker Compose (recomendado)

Sobe PostgreSQL, Redis e a aplicação:

```bash
docker compose up --build
```

A API estará disponível em `http://localhost:8080`.

### Opção 2 — Rodando localmente

Suba apenas a infraestrutura:

```bash
docker compose up -d postgres redis
```

Depois rode a aplicação:

```bash
# Linux / macOS
./mvnw spring-boot:run

# Windows (PowerShell)
.\mvnw.cmd spring-boot:run
```

> **Sem Redis?** A aplicação usa cache Redis por padrão. Para rodar localmente sem Redis, defina `CACHE_TYPE=simple` (cache em memória):
>
> ```bash
> # Linux / macOS
> CACHE_TYPE=simple ./mvnw spring-boot:run
>
> # Windows (PowerShell)
> $env:CACHE_TYPE="simple"; .\mvnw.cmd spring-boot:run
> ```

### Documentação interativa (Swagger)

- Swagger UI: <http://localhost:8080/swagger-ui.html>
- OpenAPI JSON: <http://localhost:8080/v3/api-docs>
- Health check: <http://localhost:8080/actuator/health>

---

## 🔐 Credenciais de exemplo (seed)

Criadas automaticamente no primeiro start quando `SEED_ENABLED=true` (no profile `prod` o padrão é `false`; habilite apenas em demo/local):

| Perfil | E-mail | Senha |
|--------|--------|-------|
| Admin | `admin@ecommerce.com` | `Admin@123` |
| Cliente | `customer@ecommerce.com` | `Customer@123` |

---

## ⚙️ Variáveis de ambiente

| Variável | Default | Descrição |
|----------|---------|-----------|
| `SERVER_PORT` | `8080` | Porta HTTP da aplicação |
| `DB_URL` | `jdbc:postgresql://localhost:5432/ecommerce` | URL do PostgreSQL |
| `DB_USERNAME` | `postgres` | Usuário do banco |
| `DB_PASSWORD` | `postgres` | Senha do banco |
| `REDIS_HOST` | `localhost` | Host do Redis |
| `REDIS_PORT` | `6379` | Porta do Redis |
| `CACHE_TYPE` | `redis` | Provedor de cache (`redis` ou `simple`) |
| `REDIS_PASSWORD` | vazio | Senha do Redis (usada no profile `prod`) |
| `JWT_PRIVATE_KEY` | vazio (chave efêmera em dev) | Chave privada RSA (PKCS#8, Base64 ou PEM); **obrigatória** no profile `prod` |
| `JWT_KEY_ID` | `signing-key` | `kid` da chave ativa (header do JWT) |
| `JWT_PREVIOUS_PRIVATE_KEY` | vazio | Chave anterior (opcional) para rotação de chaves |
| `JWT_PREVIOUS_KEY_ID` | `signing-key-previous` | `kid` da chave anterior |
| `JWT_EXPIRATION_MS` | `900000` | Validade do access token em ms (15 min) |
| `JWT_REFRESH_EXPIRATION_MS` | `604800000` | Validade do refresh token em ms (7 dias) |
| `JWT_ISSUER` | `ecommerce-api` | Issuer validado nos JWTs |
| `MFA_ENCRYPTION_KEY` | vazio (chave efêmera em dev) | Chave AES-256 (Base64 de 32 bytes) para cifrar o segredo TOTP em repouso; **obrigatória** no profile `prod` |
| `COOKIE_SECURE` | `false` (dev) / `true` (prod) | Flag `Secure` do cookie de refresh |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` (dev) / **obrigatório** (prod) | Origens permitidas (lista separada por vírgula; `*` é rejeitado) |
| `RATE_LIMIT_ENABLED` | `true` | Habilita o rate limiting em `/api/v1/auth/**` |
| `AUTH_RATE_LIMIT` | `20` | Máximo de requisições de autenticação por minuto por IP |
| `RATE_LIMIT_BACKEND` | `memory` (dev) / `redis` (prod) | Backend do rate limit: `redis` (Bucket4j distribuído) ou `memory` |
| `METRICS_SCRAPE_ENABLED` | `false` | Expõe `/actuator/prometheus` sem autenticação para o Prometheus (somente em rede interna) |
| `TRUST_FORWARDED_FOR` | `false` (dev) / `true` (prod) | Usa `X-Forwarded-For` para identificar o cliente (somente atrás de proxy confiável) |
| `SEED_ENABLED` | `true` (dev) / `false` (prod) | Habilita o seed de usuários |
| `SWAGGER_ENABLED` | `false` (prod) | Habilita Swagger UI / OpenAPI em produção |

> O profile `prod` (`SPRING_PROFILES_ACTIVE=prod`) exige `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST`, `JWT_PRIVATE_KEY`, `MFA_ENCRYPTION_KEY` e `CORS_ALLOWED_ORIGINS`; sem eles a aplicação **não inicia**.

---

## 📡 Endpoints

Legenda: 🔓 público · 🔒 autenticado · 👑 admin

### Autenticação

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `GET` | `/api/v1/auth/csrf` | 🔓 | Bootstrap do cookie CSRF (`XSRF-TOKEN`) para mutações |
| `POST` | `/api/v1/auth/register` | 🔓 | Registra um cliente, retorna access token e define o cookie de refresh |
| `POST` | `/api/v1/auth/login` | 🔓 | Autentica, retorna access token e define o cookie de refresh (ou `202` com desafio MFA) |
| `POST` | `/api/v1/auth/refresh` | 🍪 | Rotaciona o refresh token (cookie) e retorna novo access token |
| `POST` | `/api/v1/auth/logout` | 🍪 | Revoga o refresh token e limpa o cookie |
| `GET` | `/.well-known/jwks.json` | 🔓 | Chaves públicas RS256 (JWKS) para validação externa |
| `POST` | `/api/v1/auth/mfa/enroll` | 👑 | Inicia o cadastro de MFA (segredo base32 + URI `otpauth://`) |
| `POST` | `/api/v1/auth/mfa/confirm` | 👑 | Confirma um código TOTP e ativa o MFA |
| `GET` | `/api/v1/auth/mfa/status` | 👑 | Informa se o MFA está ativo |
| `POST` | `/api/v1/auth/mfa/disable` | 👑 | Desativa o MFA (senha atual + código TOTP recente) |
| `POST` | `/api/v1/auth/mfa/verify` | 🔓 (token de desafio) | Conclui o login com o segundo fator e retorna os tokens |

### Categorias

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `GET` | `/api/v1/categories` | 🔓 | Lista categorias |
| `GET` | `/api/v1/categories/{id}` | 🔓 | Detalha categoria |
| `POST` | `/api/v1/categories` | 👑 | Cria categoria |
| `PUT` | `/api/v1/categories/{id}` | 👑 | Atualiza categoria |
| `DELETE` | `/api/v1/categories/{id}` | 👑 | Remove categoria |

### Produtos

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `GET` | `/api/v1/products` | 🔓 | Busca paginada (`categoryId`, `name`, `page`, `size`, `sort`) |
| `GET` | `/api/v1/products/{id}` | 🔓 | Detalha produto |
| `GET` | `/api/v1/products/stats` | 👑 | Estatísticas de inventário |
| `POST` | `/api/v1/products` | 👑 | Cria produto |
| `PUT` | `/api/v1/products/{id}` | 👑 | Atualiza produto |
| `DELETE` | `/api/v1/products/{id}` | 👑 | Remove produto |

### Carrinho

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `GET` | `/api/v1/cart` | 🔒 | Carrinho do usuário autenticado |
| `POST` | `/api/v1/cart/items` | 🔒 | Adiciona item |
| `PUT` | `/api/v1/cart/items/{itemId}` | 🔒 | Atualiza quantidade (0 remove) |
| `DELETE` | `/api/v1/cart/items/{itemId}` | 🔒 | Remove item |
| `DELETE` | `/api/v1/cart` | 🔒 | Limpa o carrinho |

### Pedidos

| Método | Rota | Acesso | Descrição |
|--------|------|--------|-----------|
| `POST` | `/api/v1/orders` | 🔒 | Checkout do carrinho |
| `GET` | `/api/v1/orders` | 🔒 | Pedidos do usuário (paginado) |
| `GET` | `/api/v1/orders/{id}` | 🔒 | Detalhe de um pedido (dono) |
| `POST` | `/api/v1/orders/{id}/pay` | 🔒 | Paga pedido pendente (simulado) |
| `PATCH` | `/api/v1/orders/{id}/status` | 👑 | Atualiza status do pedido |

---

## 🧪 Exemplos de uso

### 1. Login e obtenção do token

```bash
# -c salva o cookie HttpOnly de refresh; -b envia o cookie nas chamadas seguintes
TOKEN=$(curl -s -c cookies.txt -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@ecommerce.com","password":"Customer@123"}' \
  | jq -r '.token')

# Renovar o access token (rotaciona o refresh token no cookie)
TOKEN=$(curl -s -b cookies.txt -c cookies.txt -X POST \
  http://localhost:8080/api/v1/auth/refresh | jq -r '.token')

# Encerrar a sessão (revoga o refresh token no servidor)
curl -s -b cookies.txt -X POST http://localhost:8080/api/v1/auth/logout
```

### 2. Listar produtos

```bash
curl "http://localhost:8080/api/v1/products?page=0&size=5&sort=price,asc"
```

### 3. Adicionar item ao carrinho

```bash
curl -X POST http://localhost:8080/api/v1/cart/items \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"productId":1,"quantity":2}'
```

### 4. Checkout

```bash
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Authorization: Bearer $TOKEN"
```

### 5. Pagar pedido

```bash
curl -X POST http://localhost:8080/api/v1/orders/1/pay \
  -H "Authorization: Bearer $TOKEN"
```

### 6. Admin atualiza status do pedido

```bash
ADMIN_TOKEN=$(curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ecommerce.com","password":"Admin@123"}' \
  | jq -r '.token')

curl -X PATCH http://localhost:8080/api/v1/orders/1/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"SHIPPED"}'
```

---

## 🧪 Testes

```bash
./mvnw verify
```

O `verify` compila, roda toda a suíte, gera o relatório de cobertura do **JaCoCo** em `target/site/jacoco/` e aplica um **gate de cobertura** mínimo (70% linhas, 40% branches e 60% métodos). O build falha se os limites não forem atingidos. Para rodar apenas os testes, use `./mvnw test`.

A suíte é composta por:

- **Testes unitários** (JUnit 5 + Mockito): `JwtService` (issuer, expiração, segredo fraco, JWKS/rotação), `RefreshTokenService` (hash, rotação, reuso, expiração, logout, purge, corrida), `TotpService`/`TotpSecretCipher`/`MfaService` (TOTP, anti-replay, cifragem, enroll/confirm/verify/disable), `CategoryService`, `ProductService`, `OrderService` e `RedisBucket4jRateLimiter`
- **Testes de integração de segurança** via MockMvc (`SecurityIntegrationTest`, `AuthRateLimitIntegrationTest`, `MfaIntegrationTest`): 401/403 em JSON, headers de segurança, `X-Request-Id`, CORS allowlist, RBAC, cookie `HttpOnly`/`SameSite=Strict`/`Path`, rotação/revogação de refresh token, senha fraca, sort inválido, 429 com `Retry-After` e fluxo MFA completo com auditoria
- **Testes de concorrência** (`RefreshTokenConcurrencyIntegrationTest`): duas threads usando o mesmo refresh token garantem uma única rotação válida
- **Teste de integração** com H2 em modo PostgreSQL (`@SpringBootTest`): valida Flyway, mapeamento JPA (`validate`), Spring Security beans, cache e o fluxo completo de compra
- **Teste de integração com PostgreSQL real** via Testcontainers (`PostgresTestcontainersTest`): executa as migrations no Postgres. É **ignorado automaticamente** se o Docker não estiver disponível (roda normalmente no CI)
- **Cobertura** gerada pelo JaCoCo em `target/site/jacoco/`, com gate verificando os mínimos no `verify` (70% linhas, 40% branches e 60% métodos)

---

## 🐳 Docker

A imagem usa **multi-stage build** (build com Maven/JDK 21 e runtime apenas com JRE 21), executando como usuário não-root:

```bash
docker build -t ecommerce-api .
docker run -p 8080:8080 \
  -e DB_URL=jdbc:postgresql://host.docker.internal:5432/ecommerce \
  ecommerce-api
```

---

## 🔁 CI/CD

No repositório raiz, `.github/workflows/ci.yml` executa em cada push/PR para `main`: backend com `./mvnw -B verify` (testes + gate JaCoCo + relatórios), frontend com verificação de formatação (Prettier), build e testes unitários (gate de cobertura V8 + relatório), build das imagens Docker e um job **E2E** que sobe a stack completa via Docker Compose e executa o Playwright (publicando relatórios, traces e logs em falha). O `.github/workflows/security.yml` roda CodeQL, Trivy, Gitleaks, dependency review e DAST (OWASP ZAP baseline); o `.github/workflows/release.yml` publica as imagens no GHCR com SBOM, provenance e assinatura cosign. O antigo workflow em `ecommerce-api/.github` (que nunca era executado pelo GitHub) foi removido.

---

## 📈 Possíveis evoluções

- Mensageria assíncrona com RabbitMQ/Kafka para eventos de pedido e pagamento
- Recuperação de MFA por e-mail/códigos de backup e política de MFA obrigatória para administradores
- Bloqueio progressivo de conta/CAPTCHA após tentativas repetidas (além do rate limit)
- Notificações reais do Alertmanager (webhook/Slack/e-mail) e tracing distribuído OpenTelemetry
- Testes de contrato, carga (Gatling/k6) e ampliação do DAST autenticado
- Deploy automatizado (AWS ECS / Kubernetes) com TLS gerenciado e progressive delivery

---

## 📄 Licença

Projeto sob licença MIT — sinta-se livre para usar como referência de estudos e portfólio.
