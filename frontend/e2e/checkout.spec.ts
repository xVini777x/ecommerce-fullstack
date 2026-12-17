import { expect, test } from '@playwright/test';
import { expectSnackbar, registerCustomer, uniqueEmail, uniqueSuffix } from './support';

test.describe('Carrinho, checkout e pagamento', () => {
  test('cliente adiciona produto, finaliza compra e confirma o pagamento', async ({ page }) => {
    const suffix = uniqueSuffix();
    await registerCustomer(page, `Comprador E2E ${suffix}`, uniqueEmail('comprador'));

    await page.goto('/produtos');
    await page.getByRole('link', { name: 'Ver detalhes de Clean Code' }).click();
    await expect(page).toHaveURL(/\/produtos\/\d+$/);

    await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
    await expectSnackbar(page, 'Clean Code foi adicionado ao carrinho.');

    await page.getByRole('link', { name: 'Carrinho de compras' }).click();
    await expect(page).toHaveURL(/\/carrinho$/);
    await expect(page.getByRole('heading', { name: 'Seu carrinho', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Clean Code', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Aumentar quantidade' }).click();
    await expect(page.getByText('2 itens no carrinho')).toBeVisible();

    await page.getByRole('link', { name: /Finalizar compra/ }).click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(page.getByRole('heading', { name: 'Quase lá!' })).toBeVisible();
    await expect(page.getByText('Clean Code', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Confirmar pedido' }).click();

    await expect(page).toHaveURL(/\/pedidos\/\d+$/);
    await expect(page.getByText('Pedido realizado com sucesso!')).toBeVisible();
    await expect(page.locator('app-status-badge')).toContainText('Aguardando pagamento');

    await page.getByRole('button', { name: 'Pagar agora' }).click();
    await expectSnackbar(page, /Pagamento do pedido #\d+ confirmado!/);
    await expect(page.locator('app-status-badge')).toContainText('Pago');
    await expect(page.getByRole('button', { name: 'Pagar agora' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Meus pedidos' }).first().click();
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect(page.locator('app-status-badge').first()).toContainText('Pago');
    await expect(page.getByText('Clean Code').first()).toBeVisible();
  });
});
