import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { Category, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { ProductFormDialog, ProductFormDialogData } from './product-form-dialog';

const categories: Category[] = [
  { id: 1, name: 'Eletrônicos', slug: 'eletronicos', description: null },
];

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 7,
    name: 'Fone Bluetooth',
    description: 'Sem fio',
    sku: 'SKU-7',
    price: 199.9,
    stockQuantity: 5,
    categoryId: 1,
    categoryName: 'Eletrônicos',
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
    ...overrides,
  };
}

interface DialogComponent {
  isEdit: boolean;
  saving: ReturnType<typeof import('@angular/core').signal<boolean>>;
  serverError: ReturnType<typeof import('@angular/core').signal<string | null>>;
  form: {
    setValue: (value: Record<string, unknown>) => void;
    getRawValue: () => Record<string, unknown>;
    markAllAsTouched: () => void;
    markAsDirty: () => void;
    invalid: boolean;
  };
  showError: (name: string) => boolean;
  submit: () => void;
}

function setup(data: ProductFormDialogData) {
  const api = {
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
  };
  const dialogRef = { close: vi.fn() };
  TestBed.configureTestingModule({
    imports: [ProductFormDialog],
    providers: [
      { provide: CatalogApiService, useValue: api },
      { provide: MatDialogRef, useValue: dialogRef },
      { provide: MAT_DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(ProductFormDialog);
  fixture.detectChanges();
  return {
    api,
    dialogRef,
    component: fixture.componentInstance as unknown as DialogComponent,
  };
}

describe('ProductFormDialog', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts with sane defaults for a new product', () => {
    const { component } = setup({ categories, product: null });
    expect(component.isEdit).toBe(false);
    expect(component.form.getRawValue()).toEqual({
      name: '',
      sku: '',
      categoryId: 1,
      price: null,
      stockQuantity: 0,
      description: '',
    });
  });

  it('validates the form before saving', () => {
    const { component, api } = setup({ categories, product: null });

    expect(component.showError('name')).toBe(false);
    component.submit();
    expect(api.createProduct).not.toHaveBeenCalled();
    expect(component.showError('name')).toBe(true);
  });

  it('creates a product after trimming values', () => {
    const { component, api, dialogRef } = setup({ categories, product: null });
    const saved = product({ id: 9, name: 'Teclado Mecânico' });
    api.createProduct.mockReturnValue(of(saved));

    component.form.setValue({
      name: '  Teclado Mecânico ',
      sku: ' SKU-9 ',
      categoryId: 1,
      price: 349.9,
      stockQuantity: 8,
      description: '  Switch azul  ',
    });
    component.submit();

    expect(api.createProduct).toHaveBeenCalledWith({
      name: 'Teclado Mecânico',
      description: 'Switch azul',
      sku: 'SKU-9',
      price: 349.9,
      stockQuantity: 8,
      categoryId: 1,
    });
    expect(component.saving()).toBe(false);
    expect(dialogRef.close).toHaveBeenCalledWith(saved);
  });

  it('updates an existing product', () => {
    const existing = product();
    const { component, api, dialogRef } = setup({ categories, product: existing });
    const updated = { ...existing, name: 'Fone Novo' };
    api.updateProduct.mockReturnValue(of(updated));

    expect(component.isEdit).toBe(true);
    component.submit();

    expect(api.updateProduct).toHaveBeenCalledWith(7, {
      name: 'Fone Bluetooth',
      description: 'Sem fio',
      sku: 'SKU-7',
      price: 199.9,
      stockQuantity: 5,
      categoryId: 1,
    });
    expect(dialogRef.close).toHaveBeenCalledWith(updated);
  });

  it('shows backend errors without closing the dialog', () => {
    const { component, api, dialogRef } = setup({ categories, product: product() });
    api.updateProduct.mockReturnValue(throwError(() => new Error('SKU duplicado')));

    component.submit();

    expect(component.saving()).toBe(false);
    expect(component.serverError()).toBe('SKU duplicado');
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
