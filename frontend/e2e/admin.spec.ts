import { expect, test } from '@playwright/test';
import { expectSnackbar, loginWithDemoAccount, uniqueSuffix } from './support';

test.describe('Administração de produtos', () => {
  test('admin cria, busca, edita e exclui um produto', async ({ page }) => {
    const suffix = uniqueSuffix();
    const productName = `Produto E2E ${suffix}`;
    const sku = `E2E-${suffix.toUpperCase()}`;

    await loginWithDemoAccount(page, 'admin');
    await page.locator('button[aria-haspopup="menu"]').click();
    await page.getByRole('menuitem', { name: 'Gerenciar produtos' }).click();

    await expect(page).toHaveURL(/\/admin\/produtos$/);
    await expect(page.getByRole('heading', { name: /Gerenciar produtos/ })).toBeVisible();
    // Categories are fetched in parallel with the product list; the dialog only
    // opens after they are available in the page state.
    await expect(page.locator('#admin-category option').nth(1)).toBeAttached();

    await page.getByRole('button', { name: 'Novo produto' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#product-category option').first()).toBeAttached();

    await dialog.locator('#product-name').fill(productName);
    await dialog.locator('#product-sku').fill(sku);
    await dialog.locator('#product-category').selectOption({ index: 0 });
    await dialog.locator('#product-price').fill('199.90');
    await dialog.locator('#product-stock').fill('7');
    await dialog.locator('#product-description').fill('Produto criado pelo teste E2E.');
    await dialog.getByRole('button', { name: 'Cadastrar produto' }).click();

    await expectSnackbar(page, `Produto "${productName}" cadastrado com sucesso!`);
    await expect(dialog).toHaveCount(0);

    await page.locator('#admin-search').fill(productName);
    await expect(page).toHaveURL(/\/admin\/produtos$/);
    const row = page.locator('article').filter({ hasText: productName });
    await expect(row).toBeVisible();
    await expect(row).toContainText(sku);
    await expect(row).toContainText('7 un. · baixo');

    await page.getByRole('button', { name: `Editar ${productName}` }).click();
    const editDialog = page.getByRole('dialog');
    await expect(editDialog).toBeVisible();
    await expect(editDialog.locator('#product-name')).toHaveValue(productName);
    await editDialog.locator('#product-price').fill('249.90');
    await editDialog.getByRole('button', { name: 'Salvar alterações' }).click();

    await expectSnackbar(page, `Produto "${productName}" atualizado com sucesso!`);
    await expect(editDialog).toHaveCount(0);
    await expect(row).toContainText('249,90');

    await page.getByRole('button', { name: `Excluir ${productName}` }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toContainText(productName);
    await confirmDialog.getByRole('button', { name: 'Excluir produto', exact: true }).click();

    await expectSnackbar(page, `Produto "${productName}" excluído do catálogo.`);
    await expect(page.locator('article').filter({ hasText: productName })).toHaveCount(0);
  });
});
