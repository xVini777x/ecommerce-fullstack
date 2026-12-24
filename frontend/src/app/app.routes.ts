import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'VNM Store — Tecnologia, livros e estilo em um só lugar',
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
  {
    path: 'produtos',
    title: 'Produtos — VNM Store',
    loadComponent: () => import('./pages/catalog/catalog').then((m) => m.CatalogPage),
  },
  {
    path: 'produtos/:id',
    title: 'Detalhes do produto — VNM Store',
    loadComponent: () =>
      import('./pages/product-detail/product-detail').then((m) => m.ProductDetailPage),
  },
  {
    path: 'carrinho',
    title: 'Carrinho — VNM Store',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/cart/cart').then((m) => m.CartPage),
  },
  {
    path: 'checkout',
    title: 'Checkout — VNM Store',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/checkout/checkout').then((m) => m.CheckoutPage),
  },
  {
    path: 'pedidos',
    title: 'Meus pedidos — VNM Store',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/orders/orders').then((m) => m.OrdersPage),
  },
  {
    path: 'pedidos/:id',
    title: 'Detalhes do pedido — VNM Store',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/order-detail/order-detail').then((m) => m.OrderDetailPage),
  },
  {
    path: 'entrar',
    title: 'Entrar — VNM Store',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: 'criar-conta',
    title: 'Criar conta — VNM Store',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/register/register').then((m) => m.RegisterPage),
  },
  {
    path: 'admin/produtos',
    title: 'Gerenciar produtos — VNM Store',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/admin-products/admin-products').then((m) => m.AdminProductsPage),
  },
  {
    path: 'admin/mfa',
    title: 'Segurança MFA — VNM Store',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/admin-mfa/admin-mfa').then((m) => m.AdminMfaPage),
  },
  {
    path: '**',
    title: 'Página não encontrada — VNM Store',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
