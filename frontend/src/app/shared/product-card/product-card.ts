import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLoaderCircle, lucidePlus } from '@ng-icons/lucide';
import { Product } from '../../core/models/catalog.models';
import { CartStore } from '../../core/stores/cart.store';
import { formatBRL, installments } from '../../core/utils/format';
import { ProductArt } from '../product-art/product-art';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, NgIcon, ProductArt],
  providers: [provideIcons({ lucidePlus, lucideLoaderCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="group flex h-full flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-indigo-100 hover:shadow-xl hover:shadow-indigo-500/10"
    >
      <a
        class="relative block h-48 overflow-hidden"
        [routerLink]="['/produtos', product().id]"
        [attr.aria-label]="'Ver detalhes de ' + product().name"
      >
        <app-product-art [name]="product().name" [categoryName]="product().categoryName" />
        <span
          class="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur"
        >
          {{ product().categoryName }}
        </span>
        @if (product().stockQuantity === 0) {
          <span
            class="absolute right-3 top-3 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm"
          >
            Esgotado
          </span>
        } @else if (product().stockQuantity <= 5) {
          <span
            class="absolute right-3 top-3 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-900 shadow-sm"
          >
            Últimas unidades
          </span>
        }
      </a>

      <div class="flex flex-1 flex-col p-5">
        <a
          [routerLink]="['/produtos', product().id]"
          class="line-clamp-2 text-base font-bold leading-snug text-slate-900 transition-colors hover:text-indigo-600"
        >
          {{ product().name }}
        </a>
        <p class="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500">
          {{ product().description || 'Produto selecionado com carinho pela VNM Store.' }}
        </p>

        <div class="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <p class="text-xl font-extrabold tracking-tight text-slate-900">{{ price() }}</p>
            <p class="mt-0.5 text-[11px] font-medium text-slate-400">
              ou 12x de {{ installment() }}
            </p>
          </div>
          <button
            type="button"
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/15 transition-all duration-200 hover:bg-indigo-600 hover:shadow-indigo-600/30 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
            [disabled]="isUnavailable()"
            (click)="addToCart()"
            [attr.aria-label]="'Adicionar ' + product().name + ' ao carrinho'"
          >
            @if (isPending()) {
              <ng-icon name="lucideLoaderCircle" size="20" class="animate-spin" />
            } @else {
              <ng-icon name="lucidePlus" size="20" />
            }
          </button>
        </div>
      </div>
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<Product>();

  private readonly cartStore = inject(CartStore);

  protected readonly price = computed(() => formatBRL(this.product().price));
  protected readonly installment = computed(() =>
    installments(this.product().price, 12),
  );
  protected readonly isPending = computed(
    () =>
      this.cartStore.mutating() &&
      this.cartStore.pendingProductId() === this.product().id,
  );
  protected readonly isUnavailable = computed(
    () => this.product().stockQuantity <= 0 || this.isPending(),
  );

  protected addToCart(): void {
    this.cartStore.addItem(this.product(), 1);
  }
}
