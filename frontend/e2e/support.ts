import { expect, Page } from '@playwright/test';

export const E2E_PASSWORD = 'Senha1234';

export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${uniqueSuffix()}@example.com`;
}

export async function submitLogin(page: Page): Promise<void> {
  await page
    .locator('form')
    .filter({ has: page.locator('#login-email') })
    .locator('button[type="submit"]')
    .click();
}

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/entrar');
  await expect(page.locator('#login-email')).toBeVisible();
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await submitLogin(page);
  await expect(page).not.toHaveURL(/\/entrar/);
  await expect(page.locator('button[aria-haspopup="menu"]')).toBeVisible();
}

export async function loginWithDemoAccount(page: Page, role: 'customer' | 'admin'): Promise<void> {
  await page.goto('/entrar');
  await expect(page.getByText('Contas de demonstração')).toBeVisible();
  await page
    .getByRole('button', {
      name: role === 'admin' ? /Administrador/ : /Cliente/,
    })
    .click();
  await submitLogin(page);
  await expect(page).not.toHaveURL(/\/entrar/);
  await expect(page.locator('button[aria-haspopup="menu"]')).toBeVisible();
}

export async function registerCustomer(page: Page, name: string, email: string): Promise<void> {
  await page.goto('/criar-conta');
  await expect(page.locator('#register-name')).toBeVisible();
  await page.locator('#register-name').fill(name);
  await page.locator('#register-email').fill(email);
  await page.locator('#register-password').fill(E2E_PASSWORD);
  await page.locator('#register-confirm').fill(E2E_PASSWORD);
  await page
    .locator('form')
    .filter({ has: page.locator('#register-name') })
    .locator('button[type="submit"]')
    .click();
  await expect(page).not.toHaveURL(/\/criar-conta/);
  await expect(page.locator('button[aria-haspopup="menu"]')).toBeVisible();
}

export async function logout(page: Page): Promise<void> {
  const logoutResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/auth/logout') && response.request().method() === 'POST',
  );
  await page.locator('button[aria-haspopup="menu"]').click();
  await page.getByRole('menuitem', { name: 'Sair da conta' }).click();
  expect((await logoutResponse).status()).toBe(204);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
}

export async function expectSnackbar(page: Page, text: string | RegExp): Promise<void> {
  await expect(
    page.locator('mat-snack-bar-container, .vnm-snack').filter({ hasText: text }),
  ).toBeVisible();
}
