import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCircleCheck,
  lucideCreditCard,
  lucideLoaderCircle,
  lucideLock,
  lucideReceipt,
  lucideShieldCheck,
  lucideTruck,
} from '@ng-icons/lucide';
import { Order } from '../../core/models/order.models';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApiService } from '../../core/services/order-api.service';
import { CartStore } from '../../core/stores/cart.store';
import { formatBRL, installments } from '../../core/utils/format';
import { getErrorMessage } from '../../core/utils/http-error';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { ProductArt } from '../../shared/product-art/product-art';

@Component({
  selector: 'app-checkout',
  imports: [RouterLink, NgIcon, ProductArt, EmptyState],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideCircleCheck,
      lucideCreditCard,
      lucideLoaderCircle,
      lucideLock,
      lucideReceipt,
      lucideShieldCheck,
      lucideTruck,
    }),
  ],
  templateUrl: './checkout.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPage {
  private readonly orderApi = inject(OrderApiService);
  private readonly cartStore = inject(CartStore);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly formatBRL = formatBRL;
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly isInitialLoading = computed(
    () => this.cartStore.loading() && this.cartStore.cart() === null,
  );
  protected readonly itemCountLabel = computed(() => {
    const total = this.cartStore.totalItems();
    return `${total} ${total === 1 ? 'item' : 'itens'}`;
  });
  protected readonly installment = computed(() =>
    installments(this.cartStore.total(), 12),
  );

  protected confirmOrder(): void {
    if (this.submitting() || this.cartStore.isEmpty()) {
      return;
    }
    this.submitting.set(true);
    this.error.set(null);

    this.orderApi.checkout().subscribe({
      next: (order: Order) => {
        this.submitting.set(false);
        this.cartStore.clearLocal();
        this.notify.success(`Pedido #${order.id} criado com sucesso!`);
        void this.router.navigate(['/pedidos', order.id], { state: { created: true } });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const message = getErrorMessage(err);
        this.error.set(message);
        this.notify.error(`Não foi possível finalizar o pedido: ${message}`);
        this.cartStore.load();
      },
    });
  }
}
