import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideArrowRight,
  lucideCreditCard,
  lucideLoaderCircle,
  lucideShieldCheck,
  lucideTrash2,
  lucideTruck,
} from '@ng-icons/lucide';
import { CartItem } from '../../core/models/cart.models';
import { CartStore } from '../../core/stores/cart.store';
import { formatBRL, installments } from '../../core/utils/format';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { ProductArt } from '../../shared/product-art/product-art';
import { QuantityStepper } from '../../shared/quantity-stepper/quantity-stepper';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, NgIcon, ProductArt, QuantityStepper, EmptyState],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideArrowRight,
      lucideCreditCard,
      lucideLoaderCircle,
      lucideShieldCheck,
      lucideTrash2,
      lucideTruck,
    }),
  ],
  templateUrl: './cart.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage {
  protected readonly cartStore = inject(CartStore);

  protected readonly formatBRL = formatBRL;

  protected readonly isInitialLoading = computed(
    () => this.cartStore.loading() && this.cartStore.cart() === null,
  );
  protected readonly summaryItemsLabel = computed(() => {
    const total = this.cartStore.totalItems();
    return `${total} ${total === 1 ? 'item' : 'itens'}`;
  });
  protected readonly summaryInstallment = computed(() =>
    installments(this.cartStore.total(), 12),
  );

  protected isItemPending(itemId: number): boolean {
    return this.cartStore.mutating() && this.cartStore.pendingItemId() === itemId;
  }

  protected changeQuantity(item: CartItem, quantity: number): void {
    this.cartStore.updateItem(item.itemId, quantity, item.productName);
  }

  protected remove(item: CartItem): void {
    this.cartStore.removeItem(item.itemId, item.productName);
  }

  protected clearCart(): void {
    this.cartStore.clear();
  }

  protected reload(): void {
    this.cartStore.load();
  }
}
