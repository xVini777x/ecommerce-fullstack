import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cart } from '../../core/models/cart.models';
import { CartStore } from '../../core/stores/cart.store';
import { CartPage } from './cart';

const cart: Cart = {
  id: 1,
  items: [
    {
      itemId: 11,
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

interface CartComponent {
  cartStore: {
    cart: ReturnType<typeof signal<Cart | null>>;
    loading: ReturnType<typeof signal<boolean>>;
    mutating: ReturnType<typeof signal<boolean>>;
    pendingItemId: ReturnType<typeof signal<number | null>>;
    totalItems: ReturnType<typeof signal<number>>;
    total: ReturnType<typeof signal<number>>;
    isEmpty: ReturnType<typeof signal<boolean>>;
    load: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
    removeItem: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  isInitialLoading: () => boolean;
  summaryItemsLabel: () => string;
  summaryInstallment: () => string;
  isItemPending: (itemId: number) => boolean;
  changeQuantity: (item: Cart['items'][number], quantity: number) => void;
  remove: (item: Cart['items'][number]) => void;
  clearCart: () => void;
  reload: () => void;
}

function setup(input: { loading?: boolean; cart?: Cart | null; totalItems?: number } = {}) {
  const cartValue = input.cart === undefined ? cart : input.cart;
  const store = {
    cart: signal<Cart | null>(cartValue),
    items: signal(cartValue?.items ?? []),
    loading: signal(input.loading ?? false),
    mutating: signal(false),
    pendingItemId: signal<number | null>(null),
    totalItems: signal(input.totalItems ?? cartValue?.totalItems ?? 0),
    total: signal(cartValue?.total ?? 0),
    isEmpty: signal(!cartValue || cartValue.items.length === 0),
    error: signal<string | null>(null),
    load: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  };
  TestBed.configureTestingModule({
    imports: [CartPage],
    providers: [provideRouter([]), { provide: CartStore, useValue: store }],
  });
  const fixture = TestBed.createComponent(CartPage);
  fixture.detectChanges();
  return {
    fixture,
    store,
    component: fixture.componentInstance as unknown as CartComponent,
  };
}

describe('CartPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders the cart summary and delegates quantity/removal actions', () => {
    const { component, store } = setup();

    expect(component.isInitialLoading()).toBe(false);
    expect(component.summaryItemsLabel()).toBe('2 itens');
    expect(component.summaryInstallment()).toMatch(/R\$\s?14,98/);

    store.mutating.set(true);
    store.pendingItemId.set(11);
    expect(component.isItemPending(11)).toBe(true);
    expect(component.isItemPending(12)).toBe(false);

    component.changeQuantity(cart.items[0]!, 3);
    expect(store.updateItem).toHaveBeenCalledWith(11, 3, 'Clean Code');

    component.remove(cart.items[0]!);
    expect(store.removeItem).toHaveBeenCalledWith(11, 'Clean Code');

    component.clearCart();
    expect(store.clear).toHaveBeenCalledTimes(1);

    component.reload();
    expect(store.load).toHaveBeenCalledTimes(1);
  });

  it('formats singular labels and initial loading state', () => {
    const { component } = setup({ cart: null, loading: true, totalItems: 1 });

    expect(component.isInitialLoading()).toBe(true);
    expect(component.summaryItemsLabel()).toBe('1 item');
  });
});
