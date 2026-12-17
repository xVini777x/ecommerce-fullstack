import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Order, OrderStatus } from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { OrderDetailPage } from './order-detail';

function order(status: OrderStatus, overrides: Partial<Order> = {}): Order {
  return {
    id: 10,
    userEmail: 'ana@example.com',
    status,
    total: 179.8,
    items: [
      { productId: 2, productName: 'Clean Code', unitPrice: 89.9, quantity: 2, subtotal: 179.8 },
    ],
    createdAt: '2026-01-01T10:00:00',
    updatedAt: '2026-01-01T10:00:00',
    ...overrides,
  };
}

interface DetailComponent {
  order: ReturnType<typeof signal<Order | null>>;
  loading: ReturnType<typeof signal<boolean>>;
  error: ReturnType<typeof signal<string | null>>;
  notFound: ReturnType<typeof signal<boolean>>;
  paying: ReturnType<typeof signal<boolean>>;
  justCreated: ReturnType<typeof signal<boolean>>;
  itemCount: () => number;
  isPending: () => boolean;
  isCancelled: () => boolean;
  timeline: () => Array<{
    status: OrderStatus;
    icon: string | null;
    circleClass: string;
    lineClass: string;
    labelClass: string;
  }>;
  reload: () => void;
  pay: () => void;
}

function setup() {
  const api = { getOrder: vi.fn(), pay: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  TestBed.configureTestingModule({
    imports: [OrderDetailPage],
    providers: [
      provideRouter([]),
      { provide: OrderApiService, useValue: api },
      { provide: NotificationService, useValue: notify },
    ],
  });
  return { api, notify };
}

function render(id: string) {
  const fixture = TestBed.createComponent(OrderDetailPage);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  return {
    fixture,
    component: fixture.componentInstance as unknown as DetailComponent,
  };
}

describe('OrderDetailPage', () => {
  afterEach(() => {
    window.history.replaceState(null, '');
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads the order and builds the pending timeline', () => {
    const { api } = setup();
    api.getOrder.mockReturnValue(of(order('PENDING')));
    const { component, fixture } = render('10');

    expect(api.getOrder).toHaveBeenCalledWith(10);
    expect(component.loading()).toBe(false);
    expect(component.order()?.id).toBe(10);
    expect(component.itemCount()).toBe(2);
    expect(component.isPending()).toBe(true);
    expect(component.isCancelled()).toBe(false);
    expect(component.timeline().map((step) => step.status)).toEqual([
      'PENDING',
      'PAID',
      'SHIPPED',
      'DELIVERED',
    ]);
    expect(component.timeline()[0]?.icon).toBe('lucideClock');
    expect(component.timeline()[0]?.circleClass).toContain('indigo');
    expect(component.timeline()[1]?.icon).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Clean Code');
  });

  it('marks completed and cancelled states in the timeline', () => {
    const { api } = setup();
    api.getOrder.mockReturnValue(of(order('PAID')));
    const first = render('10');
    expect(first.component.timeline()[0]?.icon).toBe('lucideCheck');
    expect(first.component.timeline()[0]?.lineClass).toBe('bg-emerald-400');
    expect(first.component.timeline()[1]?.icon).toBe('lucideClock');
    expect(first.component.isPending()).toBe(false);

    TestBed.resetTestingModule();
    const cancelled = setup();
    cancelled.api.getOrder.mockReturnValue(of(order('CANCELLED')));
    const second = render('10');
    expect(second.component.isCancelled()).toBe(true);
    expect(second.component.timeline()).toEqual([]);
  });

  it('flags invalid ids without calling the API', () => {
    const { api } = setup();
    const { component } = render('abc');

    expect(api.getOrder).not.toHaveBeenCalled();
    expect(component.loading()).toBe(false);
    expect(component.notFound()).toBe(true);
  });

  it('treats 404 and 403 responses as not found and retries other errors', () => {
    const { api } = setup();
    api.getOrder
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 })))
      .mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 500, error: { message: 'Falha no servidor' } }),
        ),
      )
      .mockReturnValueOnce(of(order('SHIPPED')));
    const { component } = render('10');

    expect(component.notFound()).toBe(true);
    expect(component.error()).toBeNull();

    component.reload();
    expect(component.notFound()).toBe(false);
    expect(component.error()).toBe('Falha no servidor');

    component.reload();
    expect(component.order()?.status).toBe('SHIPPED');
  });

  it('respects the created banner state and confirms payment', () => {
    window.history.replaceState({ created: true }, '');
    const { api, notify } = setup();
    const pending = order('PENDING');
    const paid = order('PAID');
    api.getOrder.mockReturnValue(of(pending));
    api.pay.mockReturnValue(of(paid));
    const { component } = render('10');

    expect(component.justCreated()).toBe(true);

    component.pay();

    expect(api.pay).toHaveBeenCalledWith(10);
    expect(component.paying()).toBe(false);
    expect(component.justCreated()).toBe(false);
    expect(component.order()?.status).toBe('PAID');
    expect(notify.success).toHaveBeenCalledWith('Pagamento do pedido #10 confirmado!');
  });

  it('reports payment errors and ignores non-pending orders', () => {
    const { api, notify } = setup();
    api.getOrder.mockReturnValue(of(order('PENDING')));
    api.pay.mockReturnValue(throwError(() => new Error('gateway down')));
    const { component } = render('10');

    component.pay();
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível pagar o pedido: gateway down',
    );

    component.pay();
    expect(api.pay).toHaveBeenCalledTimes(2);

    component.order.set(order('PAID'));
    component.pay();
    expect(api.pay).toHaveBeenCalledTimes(2);
  });
});
