import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { AuthStore } from '../../core/stores/auth.store';
import { CartStore } from '../../core/stores/cart.store';
import { ProductDetailPage } from './product-detail';

const product: Product = {
  id: 5,
  name: 'Fone Bluetooth',
  description: 'Cancelamento de ruído',
  sku: 'SKU-0005',
  price: 399.9,
  stockQuantity: 4,
  categoryId: 1,
  categoryName: 'Eletrônicos',
  createdAt: '2026-01-01T00:00:00',
  updatedAt: '2026-01-01T00:00:00',
};

interface DetailComponent {
  product: () => Product | null;
  related: () => Product[];
  loading: () => boolean;
  error: () => string | null;
  notFound: () => boolean;
  quantity: () => number;
  maxQuantity: () => number;
  subtotal: () => string;
  canBuy: () => boolean;
  stockState: () => { label: string } | null;
  addToCart: () => void;
  buyNow: () => void;
  reload: () => void;
  quantitySignal?: unknown;
}

describe('ProductDetailPage', () => {
  let api: {
    getProduct: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
  };
  let cart: {
    mutating: ReturnType<typeof signal<boolean>>;
    pendingProductId: ReturnType<typeof signal<number | null>>;
    addItem: ReturnType<typeof vi.fn>;
  };
  let isAuthenticated: ReturnType<typeof signal<boolean>>;
  let notify: { info: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = { getProduct: vi.fn(), getProducts: vi.fn() };
    cart = {
      mutating: signal(false),
      pendingProductId: signal<number | null>(null),
      addItem: vi.fn(),
    };
    isAuthenticated = signal(true);
    notify = { info: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CatalogApiService, useValue: api },
        { provide: CartStore, useValue: cart },
        { provide: AuthStore, useValue: { isAuthenticated } },
        { provide: NotificationService, useValue: notify },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads the product and related items from the same category', () => {
    api.getProduct.mockReturnValue(of(product));
    api.getProducts.mockReturnValue(
      of({
        content: [product, { ...product, id: 6, name: 'Outro' }],
        page: 0,
        size: 4,
        totalElements: 2,
        totalPages: 1,
        last: true,
      }),
    );

    const fixture = TestBed.createComponent(ProductDetailPage);
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as DetailComponent;

    expect(api.getProduct).toHaveBeenCalledWith(5);
    expect(api.getProducts).toHaveBeenCalledWith({
      categoryId: 1,
      page: 0,
      size: 4,
      sort: 'name,asc',
    });
    expect(component.product()).toEqual(product);
    expect(component.related().length).toBe(1);
    expect(component.related()[0]?.id).toBe(6);
    expect(component.loading()).toBe(false);
    expect(component.notFound()).toBe(false);
    expect(component.stockState()?.label).toBe('Últimas 4 unidades');
    expect(component.maxQuantity()).toBe(4);
    expect(component.canBuy()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Fone Bluetooth');
  });

  it('adds the selected quantity to the cart and supports buy now', () => {
    api.getProduct.mockReturnValue(of(product));
    api.getProducts.mockReturnValue(
      of({ content: [], page: 0, size: 4, totalElements: 0, totalPages: 0, last: true }),
    );
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(ProductDetailPage);
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as DetailComponent & {
      quantity: { set: (value: number) => void };
    };
    component.quantity.set(2);

    component.addToCart();
    expect(cart.addItem).toHaveBeenCalledWith(product, 2);

    component.buyNow();
    expect(cart.addItem).toHaveBeenCalledTimes(2);
    const options = cart.addItem.mock.calls[1]?.[2] as { onSuccess: () => void };
    options.onSuccess();
    expect(navigate).toHaveBeenCalledWith(['/carrinho']);

    isAuthenticated.set(false);
    component.buyNow();
    expect(notify.info).toHaveBeenCalledWith('Entre na sua conta para finalizar sua compra.');
    expect(navigate).toHaveBeenCalledWith(['/entrar'], {
      queryParams: { redirect: '/produtos/5?comprar=1' },
    });
  });

  it('shows not-found for invalid ids and handles API failures', () => {
    const fixture = TestBed.createComponent(ProductDetailPage);
    fixture.componentRef.setInput('id', '0');
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as DetailComponent;

    expect(component.notFound()).toBe(true);
    expect(component.loading()).toBe(false);

    api.getProduct.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 })));
    fixture.componentRef.setInput('id', '5');
    fixture.detectChanges();
    expect(api.getProduct).toHaveBeenCalledWith(5);
    expect(component.notFound()).toBe(true);
    expect(component.loading()).toBe(false);

    api.getProduct.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: {} })),
    );
    component.reload();
    expect(component.error()).toBeTruthy();
    expect(component.notFound()).toBe(false);
  });
});
