import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { Cart } from '../models/cart.models';
import { CartApiService } from '../services/cart-api.service';
import { NotificationService } from '../services/notification.service';
import { AuthStore } from './auth.store';
import { CartStore } from './cart.store';

const cart: Cart = {
  id: 10,
  items: [
    {
      itemId: 1,
      productId: 2,
      productName: 'Clean Code',
      unitPrice: 89.9,
      quantity: 2,
      subtotal: 179.8,
    },
  ],
  total: 179.8,
  totalItems: 2,
};

describe('CartStore', () => {
  let store: InstanceType<typeof CartStore>;
  let authenticated: ReturnType<typeof signal<boolean>>;
  let api: {
    getCart: ReturnType<typeof vi.fn>;
    addItem: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
    removeItem: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  let notify: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authenticated = signal(true);
    api = {
      getCart: vi.fn(),
      addItem: vi.fn(),
      updateItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    router = { url: '/produtos/7', navigate: vi.fn().mockResolvedValue(true) };

    TestBed.configureTestingModule({
      providers: [
        { provide: CartApiService, useValue: api },
        { provide: AuthStore, useValue: { isAuthenticated: authenticated } },
        { provide: NotificationService, useValue: notify },
        { provide: Router, useValue: router },
      ],
    });
    store = TestBed.inject(CartStore);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts empty with zeroed computed totals', () => {
    expect(store.isEmpty()).toBe(true);
    expect(store.items()).toEqual([]);
    expect(store.total()).toBe(0);
    expect(store.totalItems()).toBe(0);
  });

  it('does not load the cart for anonymous visitors', () => {
    authenticated.set(false);

    store.load();

    expect(api.getCart).not.toHaveBeenCalled();
    expect(store.loading()).toBe(false);
  });

  it('loads the cart and exposes computed totals', () => {
    const response$ = new Subject<Cart>();
    api.getCart.mockReturnValue(response$.asObservable());

    store.load();
    expect(store.loading()).toBe(true);

    response$.next(cart);
    response$.complete();

    expect(store.loading()).toBe(false);
    expect(store.cart()).toEqual(cart);
    expect(store.items()).toEqual(cart.items);
    expect(store.total()).toBe(179.8);
    expect(store.totalItems()).toBe(2);
    expect(store.isEmpty()).toBe(false);
  });

  it('stores a translated error when loading fails', () => {
    api.getCart.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'An unexpected error occurred' },
          }),
      ),
    );

    store.load();

    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('Ocorreu um erro inesperado. Tente novamente.');
  });

  it('redirects anonymous users to login when adding items', () => {
    authenticated.set(false);

    store.addItem({ id: 7, name: 'Fone Bluetooth' }, 1);

    expect(notify.info).toHaveBeenCalledWith(
      'Entre na sua conta para adicionar produtos ao carrinho.',
    );
    expect(router.navigate).toHaveBeenCalledWith(['/entrar'], {
      queryParams: { redirect: '/produtos/7' },
    });
    expect(api.addItem).not.toHaveBeenCalled();
  });

  it('adds items and runs the success callback', () => {
    api.addItem.mockReturnValue(of(cart));
    const onSuccess = vi.fn();

    store.addItem({ id: 2, name: 'Clean Code' }, 2, { onSuccess });

    expect(api.addItem).toHaveBeenCalledWith({ productId: 2, quantity: 2 });
    expect(store.cart()).toEqual(cart);
    expect(store.mutating()).toBe(false);
    expect(store.pendingProductId()).toBeNull();
    expect(notify.success).toHaveBeenCalledWith('Clean Code foi adicionado ao carrinho.');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('supports silent add-to-cart and notifies failures', () => {
    api.addItem.mockReturnValue(of(cart));

    store.addItem({ id: 2, name: 'Clean Code' }, 1, { silent: true });
    expect(notify.success).not.toHaveBeenCalled();

    api.addItem.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: "Insufficient stock for 'Clean Code'. Available: 1" },
          }),
      ),
    );
    store.addItem({ id: 2, name: 'Clean Code' }, 5);

    expect(store.error()).toBe(
      'Estoque insuficiente para "Clean Code". Disponível no momento: 1 unidade.',
    );
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível adicionar ao carrinho: Estoque insuficiente para "Clean Code". Disponível no momento: 1 unidade.',
    );
    expect(store.mutating()).toBe(false);
    expect(store.pendingProductId()).toBeNull();
  });

  it('updates quantities and removes items when the quantity reaches zero', () => {
    api.updateItem.mockReturnValue(of(cart));
    store.updateItem(1, 3, 'Clean Code');
    expect(api.updateItem).toHaveBeenCalledWith(1, { quantity: 3 });
    expect(store.pendingItemId()).toBeNull();

    api.removeItem.mockReturnValue(
      of({ id: 10, items: [], total: 0, totalItems: 0 }),
    );
    store.updateItem(1, 0, 'Clean Code');
    expect(api.removeItem).toHaveBeenCalledWith(1);
    expect(notify.success).toHaveBeenCalledWith('Clean Code foi removido do carrinho.');
    expect(store.isEmpty()).toBe(true);
  });

  it('removes items with fallback message and maps update errors', () => {
    api.removeItem.mockReturnValue(
      of({ id: 10, items: [], total: 0, totalItems: 0 }),
    );
    store.removeItem(1);
    expect(notify.success).toHaveBeenCalledWith('Item removido do carrinho.');

    api.updateItem.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'boom' } })),
    );
    store.updateItem(1, 2, 'Clean Code');
    expect(store.error()).toBe('boom');
    expect(store.mutating()).toBe(false);
    expect(store.pendingItemId()).toBeNull();
  });

  it('clears the cart on the server and keeps the cart id', () => {
    api.getCart.mockReturnValue(of(cart));
    store.load();

    api.clear.mockReturnValue(of(undefined));
    store.clear();

    expect(api.clear).toHaveBeenCalledTimes(1);
    expect(store.cart()).toEqual({ id: 10, items: [], total: 0, totalItems: 0 });
    expect(notify.success).toHaveBeenCalledWith('Carrinho esvaziado.');

    api.clear.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: {} })),
    );
    store.clear();
    expect(store.error()).toBeTruthy();
    expect(store.mutating()).toBe(false);
  });

  it('resets the state locally and via reset()', () => {
    api.getCart.mockReturnValue(of(cart));
    store.load();

    store.clearLocal();
    expect(store.isEmpty()).toBe(true);
    expect(store.cart()?.id).toBe(10);

    store.load();
    expect(store.isEmpty()).toBe(false);
    store.reset();
    expect(store.cart()).toBeNull();
    expect(store.isEmpty()).toBe(true);
  });
});
