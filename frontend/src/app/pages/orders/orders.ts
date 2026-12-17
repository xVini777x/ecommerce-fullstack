import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideCreditCard,
  lucideLoaderCircle,
  lucidePackage,
  lucideReceipt,
} from '@ng-icons/lucide';
import { PageResponse } from '../../core/models/catalog.models';
import { Order } from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { formatBRL, formatDateTime } from '../../core/utils/format';
import { getErrorMessage } from '../../core/utils/http-error';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Pagination } from '../../shared/pagination/pagination';
import { StatusBadge } from '../../shared/status-badge/status-badge';

const PAGE_SIZE = 5;

@Component({
  selector: 'app-orders',
  imports: [RouterLink, NgIcon, StatusBadge, EmptyState, Pagination],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideCreditCard,
      lucideLoaderCircle,
      lucidePackage,
      lucideReceipt,
    }),
  ],
  templateUrl: './orders.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersPage implements OnInit {
  private readonly orderApi = inject(OrderApiService);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private requestToken = 0;

  protected readonly formatBRL = formatBRL;
  protected readonly formatDateTime = formatDateTime;

  protected readonly orders = signal<Order[]>([]);
  protected readonly pageData = signal<Omit<PageResponse<Order>, 'content'> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly payingId = signal<number | null>(null);
  protected readonly page = signal(0);

  protected readonly totalOrders = computed(() => this.pageData()?.totalElements ?? 0);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.requestToken++;
    });
  }

  ngOnInit(): void {
    this.load(0);
  }

  private load(page: number): void {
    const token = ++this.requestToken;
    this.loading.set(true);
    this.error.set(null);
    this.orderApi.getOrders(page, PAGE_SIZE).subscribe({
      next: (response) => {
        if (token !== this.requestToken) {
          return;
        }
        const { content, ...meta } = response;
        this.orders.set(content);
        this.pageData.set(meta);
        this.page.set(meta.page);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (token !== this.requestToken) {
          return;
        }
        this.loading.set(false);
        this.error.set(getErrorMessage(err));
      },
    });
  }

  protected goToPage(target: number): void {
    this.load(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected retry(): void {
    this.load(this.page());
  }

  protected pay(order: Order): void {
    if (this.payingId() !== null) {
      return;
    }
    this.payingId.set(order.id);
    this.orderApi.pay(order.id).subscribe({
      next: (updated) => {
        this.payingId.set(null);
        this.orders.update((list) =>
          list.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.notify.success(`Pagamento do pedido #${updated.id} confirmado!`);
      },
      error: (err: unknown) => {
        this.payingId.set(null);
        this.notify.error(`Não foi possível pagar o pedido: ${getErrorMessage(err)}`);
      },
    });
  }

  protected previewItems(order: Order): string {
    const names = order.items.slice(0, 2).map((item) => item.productName);
    const extra = order.items.length - names.length;
    const base = names.join(' + ');
    return extra > 0
      ? `${base} + ${extra} ${extra === 1 ? 'outro item' : 'outros itens'}`
      : base;
  }

  protected itemCount(order: Order): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }
}
