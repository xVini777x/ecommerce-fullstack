import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Cart } from '../../core/models/cart.models';
import { Order } from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { CartStore } from '../../core/stores/cart.store';
import { CheckoutPage } from './checkout';

const cart: Cart = {
  id: 1,
  items: [
    {
      itemId: 11,
      productId: 2,
      productName: 'Clean Code',
      unitPrice: 89.9,
      quantity: 1,
      subtotal: 89.9,
    },
  ],
  total: 89.9,
  totalItems: 1,
};

const order: Order = {
  id: 42,
  userEmail: 'ana@example.com',
  status: 'PENDING',
  total: 89.9,
  items: [
    { productId: 2, productName: 'Clean Code', unitPrice: 89.9, quantity: 1, subtotal: 89.9 },
  ],
  createdAt: '2026-01-01T00:00:00',
  updatedAt: '2026-01-01T00:00:00',
};

interface CheckoutComponent {
  submitting: ReturnType<typeof signal<boolean>>;
  error: ReturnType<typeof signal<string | null>>;
  isInitialLoading: () => boolean;
  itemCountLabel: () => string;
  installment: () => string;
  confirmOrder: () => void;
}

function setup(options: { cart?: Cart | null; loading?: boolean; totalItems?: number } = {}) {
  const cartValue = options.cart === undefined ? cart : options.cart;
  const cartStore = {
    cart: signal<Cart | null>(cartValue),
    items: signal(cartValue?.items ?? []),
    loading: signal(options.loading ?? false),
    mutating: signal(false),
    totalItems: signal(options.totalItems ?? cartValue?.totalItems ?? 0),
    total: signal(cartValue?.total ?? 0),
    isEmpty: signal(!cartValue || cartValue.items.length === 0),
    error: signal<string | null>(null),
    clearLocal: vi.fn(),
    load: vi.fn(),
  };
  const orderApi = { checkout: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  TestBed.configureTestingModule({
    imports: [CheckoutPage],
    providers: [
      provideRouter([]),
      { provide: CartStore, useValue: cartStore },
      { provide: OrderApiService, useValue: orderApi },
      { provide: NotificationService, useValue: notify },
    ],
  });
  const fixture = TestBed.createComponent(CheckoutPage);
  fixture.detectChanges();
  return {
    cartStore,
    orderApi,
    notify,
    component: fixture.componentInstance as unknown as CheckoutComponent,
  };
}

describe('CheckoutPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('exposes cart summary computed values', () => {
    const { component } = setup();
    expect(component.isInitialLoading()).toBe(false);
    expect(component.itemCountLabel()).toBe('1 item');
    expect(component.installment()).toMatch(/R\$\s?7,49/);

    TestBed.resetTestingModule();
    const emptyLoading = setup({ cart: null, loading: true });
    expect(emptyLoading.component.isInitialLoading()).toBe(true);
    expect(emptyLoading.component.itemCountLabel()).toBe('0 itens');
  });

  it('creates the order and navigates to its detail page', () => {
    const { component, orderApi, cartStore, notify } = setup();
    orderApi.checkout.mockReturnValue(of(order));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.confirmOrder();

    expect(orderApi.checkout).toHaveBeenCalledTimes(1);
    expect(component.submitting()).toBe(false);
    expect(cartStore.clearLocal).toHaveBeenCalledTimes(1);
    expect(notify.success).toHaveBeenCalledWith('Pedido #42 criado com sucesso!');
    expect(navigate).toHaveBeenCalledWith(['/pedidos', 42], { state: { created: true } });
  });

  it('surfaces checkout errors and reloads the cart', () => {
    const { component, orderApi, cartStore, notify } = setup();
    orderApi.checkout.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: "Insufficient stock for 'Clean Code'. Available: 0" },
          }),
      ),
    );

    component.confirmOrder();

    expect(component.submitting()).toBe(false);
    expect(component.error()).toBe(
      'Estoque insuficiente para "Clean Code". Disponível no momento: 0 unidades.',
    );
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível finalizar o pedido: Estoque insuficiente para "Clean Code". Disponível no momento: 0 unidades.',
    );
    expect(cartStore.load).toHaveBeenCalledTimes(1);
  });

  it('ignores repeated submissions while the cart is empty or submitting', () => {
    const empty = setup({ cart: null });
    empty.component.confirmOrder();
    expect(empty.orderApi.checkout).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const busy = setup();
    busy.component.submitting.set(true);
    busy.component.confirmOrder();
    expect(busy.orderApi.checkout).not.toHaveBeenCalled();
  });
});
