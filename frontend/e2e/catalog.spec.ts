import { expect, test } from '@playwright/test';

test.describe('Catálogo', () => {
  test('lista produtos, filtra por busca e categoria, ordena e abre os detalhes', async ({
    page,
  }) => {
    await page.goto('/produtos');

    await expect(page.getByRole('link', { name: 'Ver detalhes de Clean Code' })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Ver detalhes de Notebook Dev 16GB' }),
    ).toBeVisible();

    await page.locator('#catalog-search').fill('Clean Code');
    await expect(page).toHaveURL(/name=Clean/);
    await expect(page.getByRole('link', { name: 'Ver detalhes de Clean Code' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver detalhes de Notebook Dev 16GB' })).toHaveCount(
      0,
    );

    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(
      page.getByRole('link', { name: 'Ver detalhes de Notebook Dev 16GB' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^Livros/ }).click();
    await expect(page).toHaveURL(/categoryId=2/);
    await expect(page.getByRole('link', { name: 'Ver detalhes de Clean Code' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver detalhes de Design Patterns' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver detalhes de Notebook Dev 16GB' })).toHaveCount(
      0,
    );

    await page.locator('#catalog-sort').selectOption('price,desc');
    await expect(page).toHaveURL(/sort=price,desc/);
    await expect(page.getByRole('link', { name: 'Ver detalhes de Design Patterns' })).toBeVisible();

    await page.getByRole('button', { name: 'Limpar filtros' }).click();
    await expect(page).not.toHaveURL(/categoryId=/);
    await page.getByRole('link', { name: 'Ver detalhes de Clean Code' }).click();

    await expect(page).toHaveURL(/\/produtos\/\d+$/);
    await expect(page.getByRole('heading', { name: 'Clean Code', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toBeVisible();
  });
});
