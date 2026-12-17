import { expect, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  expectSnackbar,
  login,
  loginWithDemoAccount,
  logout,
  registerCustomer,
  uniqueEmail,
  uniqueSuffix,
} from './support';

test.describe('Autenticação e sessão', () => {
  test('cadastro, logout e novo login de cliente', async ({ page }) => {
    const suffix = uniqueSuffix();
    const name = `Cliente E2E ${suffix}`;
    const email = uniqueEmail('cliente');

    await registerCustomer(page, name, email);
    await expect(page).toHaveURL(/\/$/);
    await expectSnackbar(page, /Conta criada com sucesso/);

    await logout(page);

    await login(page, email, E2E_PASSWORD);
    await page.locator('button[aria-haspopup="menu"]').click();
    await expect(page.getByRole('menu')).toContainText(name);
    await expect(page.getByRole('menu')).toContainText(email);
  });

  test('preserva a rota protegida como destino após o login', async ({ page }) => {
    await page.goto('/carrinho');

    await expect(page).toHaveURL(/\/entrar\?redirect=%2Fcarrinho/);

    await page.getByRole('button', { name: /Cliente/ }).click();
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/carrinho$/);
    await expect(page.getByRole('heading', { name: 'Seu carrinho' })).toBeVisible();
  });

  test('restaura a sessão ao recarregar e expira quando o refresh token some', async ({
    page,
    context,
  }) => {
    await loginWithDemoAccount(page, 'customer');
    await expect(page.getByRole('link', { name: 'Meus pedidos' }).first()).toBeVisible();

    const cookies = await context.cookies();
    expect(cookies.some((cookie) => cookie.name === 'XSRF-TOKEN')).toBe(true);
    expect(cookies.some((cookie) => cookie.name === 'refresh_token' && cookie.httpOnly)).toBe(true);

    const refreshResponse = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/auth/refresh') && response.request().method() === 'POST',
    );
    await page.reload();
    expect((await refreshResponse).status()).toBe(200);
    await expect(page.locator('button[aria-haspopup="menu"]')).toBeVisible();

    await context.clearCookies();
    await page.reload();

    await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
    await expect(page.locator('button[aria-haspopup="menu"]')).toHaveCount(0);

    await page.goto('/pedidos');
    await expect(page).toHaveURL(/\/entrar\?redirect=%2Fpedidos/);
  });

  test('bloqueia o acesso de clientes à área administrativa', async ({ page }) => {
    await loginWithDemoAccount(page, 'customer');

    await page.goto('/admin/produtos');

    await expect(page).toHaveURL(/\/$/);
    await expectSnackbar(page, 'Acesso restrito a administradores.');
  });
});
