import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Order, OrderItem } from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { OrdersPage } from './orders';

function item(name: string, quantity = 1): OrderItem {
  return {
    productId: 1,
    productName: name,
    unitPrice: 50,
    quantity,
    subtotal: 50 * quantity,
  };
}

function order(id: number, overrides: Partial<Order> = {}): Order {
  return {
    id,
    userEmail: 'ana@example.com',
    status: 'PENDING',
    total: 50,
    items: [item('Clean Code', 2)],
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
    ...overrides,
  };
}

interface OrdersComponent {
  orders: ReturnType<typeof signal<Order[]>>;
  loading: ReturnType<typeof signal<boolean>>;
  error: ReturnType<typeof signal<string | null>>;
  payingId: ReturnType<typeof signal<number | null>>;
  page: ReturnType<typeof signal<number>>;
  totalOrders: () => number;
  goToPage: (page: number) => void;
  retry: () => void;
  pay: (order: Order) => void;
  previewItems: (order: Order) => string;
  itemCount: (order: Order) => number;
}

function setup() {
  const api = { getOrders: vi.fn(), pay: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  TestBed.configureTestingModule({
    imports: [OrdersPage],
    providers: [
      provideRouter([]),
      { provide: OrderApiService, useValue: api },
      { provide: NotificationService, useValue: notify },
    ],
  });
  return { api, notify };
}

async function render() {
  const fixture = TestBed.createComponent(OrdersPage);
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    fixture,
    component: fixture.componentInstance as unknown as OrdersComponent,
  };
}

describe('OrdersPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads orders and exposes pagination totals', async () => {
    const { api } = setup();
    const orders = [order(1), order(2)];
    api.getOrders.mockReturnValue(
      of({ content: orders, page: 0, size: 5, totalElements: 7, totalPages: 2, last: false }),
    );
    const { component, fixture } = await render();

    expect(api.getOrders).toHaveBeenCalledWith(0, 5);
    expect(component.loading()).toBe(false);
    expect(component.orders()).toEqual(orders);
    expect(component.totalOrders()).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Clean Code');
  });

  it('handles loading errors and retries from the current page', async () => {
    const { api } = setup();
    api.getOrders
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(
        of({ content: [order(3)], page: 0, size: 5, totalElements: 1, totalPages: 1, last: true }),
      );
    const { component } = await render();

    expect(component.loading()).toBe(false);
    expect(component.error()).toBe('offline');
    expect(component.orders()).toEqual([]);

    component.retry();
    expect(api.getOrders).toHaveBeenLastCalledWith(0, 5);
    expect(component.error()).toBeNull();
    expect(component.orders().length).toBe(1);
  });

  it('navigates pages and scrolls to the top', async () => {
    const { api } = setup();
    api.getOrders.mockReturnValue(
      of({ content: [order(1)], page: 1, size: 5, totalElements: 6, totalPages: 2, last: true }),
    );
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { component } = await render();

    component.goToPage(1);

    expect(api.getOrders).toHaveBeenLastCalledWith(1, 5);
    expect(component.page()).toBe(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('pays an order and replaces it in the list', async () => {
    const { api, notify } = setup();
    const pending = order(1);
    const paid = { ...pending, status: 'PAID' as const };
    api.getOrders.mockReturnValue(
      of({ content: [pending], page: 0, size: 5, totalElements: 1, totalPages: 1, last: true }),
    );
    api.pay.mockReturnValue(of(paid));
    const { component } = await render();

    component.pay(pending);

    expect(api.pay).toHaveBeenCalledWith(1);
    expect(component.payingId()).toBeNull();
    expect(component.orders()[0]?.status).toBe('PAID');
    expect(notify.success).toHaveBeenCalledWith('Pagamento do pedido #1 confirmado!');
  });

  it('reports payment errors and ignores concurrent payments', async () => {
    const { api, notify } = setup();
    const pending = order(1);
    api.getOrders.mockReturnValue(
      of({ content: [pending], page: 0, size: 5, totalElements: 1, totalPages: 1, last: true }),
    );
    api.pay.mockReturnValue(throwError(() => new Error('gateway down')));
    const { component } = await render();

    component.payingId.set(1);
    component.pay(pending);
    expect(api.pay).not.toHaveBeenCalled();
    component.payingId.set(null);

    component.pay(pending);
    expect(component.payingId()).toBeNull();
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível pagar o pedido: gateway down',
    );
  });

  it('formats item previews and totals', async () => {
    const { api } = setup();
    api.getOrders.mockReturnValue(
      of({ content: [], page: 0, size: 5, totalElements: 0, totalPages: 0, last: true }),
    );
    const { component } = await render();

    expect(component.previewItems(order(1, { items: [item('A'), item('B')] }))).toBe('A + B');
    expect(component.previewItems(order(1, { items: [item('A'), item('B'), item('C')] }))).toBe(
      'A + B + 1 outro item',
    );
    expect(
      component.previewItems(order(1, { items: [item('A'), item('B'), item('C'), item('D')] })),
    ).toBe('A + B + 2 outros itens');
    expect(component.itemCount(order(1, { items: [item('A', 2), item('B', 3)] }))).toBe(5);
  });
});
