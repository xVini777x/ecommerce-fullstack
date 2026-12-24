import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCheck,
  lucideCircleCheck,
  lucideCircleX,
  lucideClock,
  lucideCreditCard,
  lucideLoaderCircle,
  lucideReceipt,
  lucideShieldCheck,
} from '@ng-icons/lucide';
import {
  ORDER_STATUS_FLOW,
  ORDER_STATUS_META,
  Order,
  OrderStatus,
} from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { formatBRL, formatDateTime } from '../../core/utils/format';
import { getErrorMessage, getErrorStatus } from '../../core/utils/http-error';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { ProductArt } from '../../shared/product-art/product-art';
import { StatusBadge } from '../../shared/status-badge/status-badge';

interface TimelineStep {
  status: OrderStatus;
  index: number;
  label: string;
  description: string;
  icon: string | null;
  circleClass: string;
  lineClass: string;
  labelClass: string;
}

@Component({
  selector: 'app-order-detail',
  imports: [RouterLink, NgIcon, ProductArt, StatusBadge, EmptyState],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideCheck,
      lucideCircleCheck,
      lucideCircleX,
      lucideClock,
      lucideCreditCard,
      lucideLoaderCircle,
      lucideReceipt,
      lucideShieldCheck,
    }),
  ],
  templateUrl: './order-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetailPage {
  /** Bound automatically from the `:id` route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly orderApi = inject(OrderApiService);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private requestToken = 0;

  protected readonly formatBRL = formatBRL;
  protected readonly formatDateTime = formatDateTime;
  protected readonly statusMeta = ORDER_STATUS_META;

  protected readonly order = signal<Order | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notFound = signal(false);
  protected readonly paying = signal(false);
  protected readonly justCreated = signal(false);

  protected readonly itemCount = computed(() =>
    (this.order()?.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
  );
  protected readonly isPending = computed(() => this.order()?.status === 'PENDING');
  protected readonly isCancelled = computed(() => this.order()?.status === 'CANCELLED');

  protected readonly timeline = computed<TimelineStep[]>(() => {
    const order = this.order();
    if (!order || order.status === 'CANCELLED') {
      return [];
    }
    const currentIndex = ORDER_STATUS_FLOW.indexOf(order.status);
    return ORDER_STATUS_FLOW.map((status, index) => {
      const meta = ORDER_STATUS_META[status];
      const done = index < currentIndex;
      const current = index === currentIndex;
      return {
        status,
        index,
        label: meta.label,
        description: meta.description,
        icon: done ? 'lucideCheck' : current ? 'lucideClock' : null,
        circleClass: done
          ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
          : current
            ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
            : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-slate-200 bg-white text-xs font-bold text-slate-400',
        lineClass: done ? 'bg-emerald-400' : 'bg-slate-200',
        labelClass:
          done || current ? 'text-sm font-bold text-slate-900' : 'text-sm font-bold text-slate-400',
      };
    });
  });

  constructor() {
    this.justCreated.set(Boolean(window.history.state?.created));

    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });

    this.destroyRef.onDestroy(() => {
      this.requestToken++;
    });
  }

  private load(id: number): void {
    const token = ++this.requestToken;
    this.error.set(null);
    this.notFound.set(false);
    this.order.set(null);

    if (!Number.isFinite(id) || id <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.loading.set(true);
    this.orderApi.getOrder(id).subscribe({
      next: (order) => {
        if (token !== this.requestToken) {
          return;
        }
        this.order.set(order);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (token !== this.requestToken) {
          return;
        }
        this.loading.set(false);
        const status = getErrorStatus(err);
        if (status === 404 || status === 403) {
          this.notFound.set(true);
        } else {
          this.error.set(getErrorMessage(err));
        }
      },
    });
  }

  protected reload(): void {
    this.load(Number(this.id()));
  }

  protected pay(): void {
    const order = this.order();
    if (!order || this.paying() || order.status !== 'PENDING') {
      return;
    }
    this.paying.set(true);
    this.orderApi.pay(order.id).subscribe({
      next: (updated) => {
        this.paying.set(false);
        this.justCreated.set(false);
        this.order.set(updated);
        this.notify.success(`Pagamento do pedido #${updated.id} confirmado!`);
      },
      error: (err: unknown) => {
        this.paying.set(false);
        this.notify.error(`Não foi possível pagar o pedido: ${getErrorMessage(err)}`);
      },
    });
  }
}
