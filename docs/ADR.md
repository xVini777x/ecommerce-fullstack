# Registros de Decisão de Arquitetura (ADR)

Decisões relevantes de arquitetura e segurança, registradas de forma curta e referenciável. O formato segue o *Architecture Decision Record* de Michael Nygard.

- [ADR-001: Autenticação stateless com JWT de acesso curto + refresh token opaco](#adr-001-autenticação-stateless-com-jwt-de-acesso-curto--refresh-token-opaco)
- [ADR-002: Rotação e detecção de reuso de refresh token](#adr-002-rotação-e-detecção-de-reuso-de-refresh-token)
- [ADR-003: Proteção CSRF por double-submit](#adr-003-proteção-csrf-por-double-submit)
- [ADR-004: Imagens de container non-root](#adr-004-imagens-de-container-non-root)
- [ADR-005: MFA TOTP com segredo cifrado e anti-replay](#adr-005-mfa-totp-com-segredo-cifrado-e-anti-replay)

---

## ADR-001: Autenticação stateless com JWT de acesso curto + refresh token opaco

**Status:** aceito

**Contexto:** a API precisa autenticar clientes e administradores em uma SPA servida em origem única. Manter sessões de servidor (stateful) dificultaria o escalonamento horizontal e a portabilidade entre ambientes.

**Decisão:** autenticação stateless baseada em dois artefatos com propósitos distintos:

- **Access token JWT** assinado (RS256 com JWKS), de validade curta (15 min), entregue no corpo da resposta e mantido apenas em memória no frontend;
- **Refresh token opaco** de 256 bits, entregue em cookie `HttpOnly`/`SameSite=Strict` restrito a `/api/v1/auth`, com apenas o hash SHA-256 persistido no banco.

**Consequências:** sessões sem estado no servidor e facilidade de escalar; em contrapartida, a revogação imediata de um access token roubado não é possível — o risco é mitigado pela validade curta e pela rotação com detecção de reuso (ADR-002).

## ADR-002: Rotação e detecção de reuso de refresh token

**Status:** aceito

**Contexto:** refresh tokens têm vida longa (7 dias); se um deles vazar, o atacante pode renovar sessões indefinidamente.

**Decisão:** a cada `POST /api/v1/auth/refresh`, o token apresentado é revogado com um `UPDATE` condicional atômico (`revoked_at IS NULL`) e um novo é emitido (rotação). Se o token existir mas o `UPDATE` não afetar linhas (corrida/reuso), o servidor interpreta como reuso (possível vazamento) e revoga **todas** as sessões do usuário.

**Consequências:** limita a janela de abuso de um token roubado e dá visibilidade de comprometimento, inclusive sob concorrência; exige que o cliente trate corridas de refresh com *single-flight* (requisições concorrentes compartilham a mesma chamada).

## ADR-003: Proteção CSRF por double-submit

**Status:** aceito

**Contexto:** o refresh token trafega em cookie e o frontend usa `withCredentials`. Mutações de estado poderiam ser exploradas por CSRF.

**Decisão:** usar o mecanismo *double-submit cookie* do Spring Security: o servidor emite um cookie `XSRF-TOKEN` legível por JavaScript e exige que toda mutação (POST/PUT/PATCH/DELETE) apresente o mesmo valor no header `X-XSRF-TOKEN`. O cookie de refresh, por ser `HttpOnly` e `SameSite=Strict`, não é legível por JS nem enviado em requisições cross-site.

**Consequências:** proteção sem estado no servidor; o frontend precisa orquestrar o bootstrap do cookie (`GET /auth/csrf`) antes de mutações, e o header é permitido no CORS.

## ADR-004: Imagens de container non-root

**Status:** aceito

**Contexto:** containers executando como `root` aumentam o impacto de uma fuga de container ou de uma RCE na aplicação.

**Decisão:** todas as imagens executam como usuário sem privilégios: a API usa o usuário `spring` da base Temurin e o frontend usa `USER 101:101` sobre `nginx-unprivileged`. Builds multi-stage mantêm as imagens enxutas e aplicam patches de SO para reduzir CVEs.

**Consequências:** menor superfície de ataque em caso de comprometimento; exige portas acima de 1024 e ajuste de permissões de diretórios e volumes.

## ADR-005: MFA TOTP com segredo cifrado e anti-replay

**Status:** aceito

**Contexto:** administradores merecem um segundo fator, mas guardar o segredo TOTP em texto puro no banco e aceitar o mesmo código dentro da janela de tolerância de ±1 passo (90s) permitiria comprometimento em massa do banco ou replay de um código interceptado.

**Decisão:** manter MFA (TOTP) para `ADMIN` com o segredo cifrado em repouso com AES-256-GCM (`MFA_ENCRYPTION_KEY`, formato `enc:v1:`) e persistir o último passo de tempo aceito por usuário (`users.totp_last_used_step`) com `UPDATE` condicional atômico, rejeitando códigos de passos já usados ou concorrentes. A desativação exige senha atual e código recente; os eventos são auditados em `audit_log`.

**Consequências:** o profile `prod` exige `MFA_ENCRYPTION_KEY` (Base64 de 32 bytes) e falha sem ela; em dev/teste uma chave efêmera é gerada com aviso. Um administrador que perder o autenticador não consegue desativar o MFA sozinho pelo app (roadmap: códigos de backup/recuperação).
