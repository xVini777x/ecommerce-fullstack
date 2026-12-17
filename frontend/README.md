# ✨ VNM Store — Frontend

Interface web moderna e responsiva para a **E-commerce API** (`ecommerce-api`), construída com **Angular 22**, **Tailwind CSS v4**, **Angular Material**, **NgRx Signals**, **Swiper** e ícones **Lucide** (`@ng-icons`).

A proposta visual é uma vitrine premium com tema claro em tons de índigo/violeta/fúcsia, tipografia **Plus Jakarta Sans**, animações suaves e componentes próprios — cobrindo toda a jornada de compra, autenticação e administração do catálogo.

---

## 🧱 Stack

| Categoria | Tecnologia |
|-----------|------------|
| Framework | Angular 22 (standalone, zoneless, signals, OnPush, control flow `@if/@for`) |
| Linguagem | TypeScript 6 |
| Estilos | Tailwind CSS v4 + PostCSS + tema Material (`indigo-pink`) |
| Componentes | Angular Material / CDK (dialogs, snackbar) |
| Estado | NgRx Signals (`signalStore`) |
| HTTP | `HttpClient` + interceptor funcional (`Bearer` + refresh single-flight em `401`) |
| Formulários | Reactive Forms (login, cadastro e CRUD de produtos) |
| Carrossel | Swiper 14 |
| Ícones | `@ng-icons/core` + `@ng-icons/lucide` |
| Testes | Vitest |

---

## ✨ Funcionalidades

- **Home**: hero em carrossel (Swiper), benefícios, categorias, destaques e curadoria de produtos.
- **Catálogo** (`/produtos`): busca com debounce, filtro por categoria, ordenação, paginação e filtros sincronizados na URL.
- **Detalhe do produto** (`/produtos/:id`): arte generativa por categoria, controle de quantidade, estoque, parcelamento, adicionar ao carrinho/comprar agora e relacionados.
- **Carrinho** (`/carrinho`, autenticado): lista de itens, stepper de quantidade, remoção, limpar carrinho e resumo com frete grátis acima de R$ 299.
- **Checkout** (`/checkout`, autenticado): revisão dos itens, entrega/pagamento simulados, criação do pedido e redirecionamento para o detalhe.
- **Meus pedidos** (`/pedidos`, autenticado): histórico paginado, pagamento de pedidos pendentes e acesso ao detalhe.
- **Detalhe do pedido** (`/pedidos/:id`, autenticado): timeline de status, itens, resumo e pagamento simulado.
- **Login e cadastro** (`/entrar`, `/criar-conta`): validação reativa, toggle de senha, contas de demonstração com preenchimento automático, preservação de `redirect` e aviso de sessão expirada.
- **Admin de produtos** (`/admin/produtos`, apenas `ADMIN`): estatísticas de catálogo, busca por nome, filtro por categoria, listagem responsiva paginada, criação/edição em diálogo (`MatDialog`) e exclusão com confirmação.
- **UX**: guards de rota (auth/admin/guest), toasts, skeletons, empty states e página 404 personalizada.
- **Sessão segura**: o access token JWT fica **apenas em memória** no `AuthStore`; o refresh token vive em cookie `HttpOnly`/`SameSite=Strict` inacessível ao JavaScript. Apenas o perfil não sensível (`nome`, `e-mail`, `papel`) é salvo em `localStorage` (`vnm.user`); a chave legada `vnm.session` é removida automaticamente.
- **Restauração e refresh**: `provideAppInitializer` chama `AuthStore.restore()` (`POST /api/v1/auth/refresh`) antes dos guards; em `401` de uma chamada autenticada o interceptor faz **um único refresh** (single-flight) e repete a requisição original. Se o refresh falhar, a sessão é limpa e o usuário vai para `/entrar?expired=1`.
- **Logout**: chama `POST /api/v1/auth/logout` (revoga o refresh token no servidor e limpa o cookie) e limpa imediatamente o estado local.
- **Headers e CSP**: `Content-Security-Policy` no `index.html` e no Nginx (produção); o build de produção usa `environment.prod.ts` com `apiUrl: '/api/v1'` (same-origin via proxy reverso, sem CORS).

---

## 🚀 Como executar

### Pré-requisitos

- **Node.js 24+** (com npm 11+)
- **Backend `ecommerce-api` em execução** em `http://localhost:8080` (consulte `../ecommerce-api/README.md`)

### 1. Subir o backend

Em `ecommerce-api/`:

```bash
# Opção 1 — tudo com Docker Compose (PostgreSQL + Redis + API)
docker compose up --build
```

```powershell
# Opção 2 — infraestrutura via Docker e API local (Windows/PowerShell)
docker compose up -d postgres redis
.\mvnw.cmd spring-boot:run
```

A API estará em `http://localhost:8080` (Swagger em `http://localhost:8080/swagger-ui.html`).

### 2. Subir o frontend

Em `frontend/`:

```bash
npm install
npm start
```

Acesse `http://localhost:4200/`. A aplicação recarrega automaticamente ao editar os arquivos.

> Em desenvolvimento a URL da API fica em `src/environments/environment.ts` (`apiUrl: 'http://localhost:8080/api/v1'`) e o backend libera CORS para `http://localhost:4200` via `CORS_ALLOWED_ORIGINS`. Em produção o build substitui por `src/environments/environment.prod.ts` (`apiUrl: '/api/v1'`), servido pelo Nginx que faz proxy para o container da API.

### 3. Stack completa com Docker (raiz do repositório)

```bash
cp ../.env.example ../.env   # edite os segredos
docker compose -f ../docker-compose.yml up --build
```

Acesse `http://localhost:8080`. O container `web` (Nginx non-root) serve o build de produção e faz proxy de `/api/` para a API; `/actuator/` não é exposto publicamente.

---

## 🔐 Credenciais de demonstração

Criadas pelo seed do backend (`SEED_ENABLED=true`):

| Perfil | E-mail | Senha | Acesso |
|--------|--------|-------|--------|
| Admin | `admin@ecommerce.com` | `Admin@123` | Loja + gerenciamento de produtos |
| Cliente | `customer@ecommerce.com` | `Customer@123` | Loja, carrinho e pedidos |

Na tela de login há botões que preenchem automaticamente cada conta.

---

## 📜 Scripts

| Comando | Descrição |
|---------|-----------|
| `npm start` | Servidor de desenvolvimento (`ng serve`) em `http://localhost:4200` |
| `npm run build` | Build de produção em `dist/frontend` |
| `npm test -- --watch=false` | Executa os testes unitários (Vitest) uma vez |
| `npm run watch` | Build em modo desenvolvimento com watch |

---

## 🗂️ Estrutura do projeto

```
src/
├── app/
│   ├── core/
│   │   ├── guards/          # authGuard, adminGuard, guestGuard
│   │   ├── interceptors/    # Bearer + refresh single-flight em 401
│   │   ├── models/          # auth, catálogo, carrinho, pedidos, ApiError
│   │   ├── services/        # Auth, Catalog, Cart, Order, Notification
│   │   ├── stores/          # AuthStore e CartStore (NgRx Signals)
│   │   └── utils/           # perfil em localStorage (sem token), erros, formatação
│   ├── layout/              # header e footer
│   ├── pages/               # home, catalog, product-detail, cart, checkout,
│   │                        # orders, order-detail, login, register,
│   │                        # admin-products (+ product-form-dialog), not-found
│   ├── shared/              # product-art/card, status-badge, empty-state,
│   │                        # pagination, confirm-dialog, quantity-stepper,
│   │                        # auth-aside
│   ├── app.config.ts        # router + httpClient + APP_INITIALIZER de sessão
│   ├── app.routes.ts        # rotas lazy com guards
│   └── app.ts               # shell (header/footer, scroll, sync do carrinho)
├── environments/            # environment.ts (dev) e environment.prod.ts (same-origin)
├── styles.css               # Tailwind v4 (@theme, componentes), Swiper e Material
└── index.html               # fontes, título, meta, CSP e favicon
```

---

## 🎨 Tema e estilos

- Tokens e utilitários globais em `src/styles.css`: paleta `brand`, animações (`float`, `fade-up`, `fade-in`, `shimmer`, `pop`), `.btn*`, `.input`, `.card`, `.chip`, `.eyebrow`, `.skeleton`, estilos de snackbar/dialog e scrollbar.
- **Tailwind v4**: configurado via PostCSS (`.postcssrc.json`), sem `tailwind.config.js`; gradientes usam `bg-linear-to-*` e foco usa `focus-visible:ring-4`.
- **Angular Material**: tema `indigo-pink` e CSS do Swiper adicionados em `angular.json` antes de `src/styles.css`.

---

## 🧪 Testes

```bash
npm test -- --watch=false
```

O projeto usa o builder `@angular/build:unit-test` com **Vitest** e `jsdom`. A suíte atual cobre a criação/renderização do shell (`src/app/app.spec.ts`).
