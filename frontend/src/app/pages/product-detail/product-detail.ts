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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronRight,
  lucideLoaderCircle,
  lucideRefreshCw,
  lucideShieldCheck,
  lucideShoppingBag,
  lucideTruck,
  lucideZap,
} from '@ng-icons/lucide';
import { Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { AuthStore } from '../../core/stores/auth.store';
import { CartStore } from '../../core/stores/cart.store';
import { formatBRL, installments } from '../../core/utils/format';
import { getErrorMessage, getErrorStatus } from '../../core/utils/http-error';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { ProductArt } from '../../shared/product-art/product-art';
import { ProductCard } from '../../shared/product-card/product-card';
import { QuantityStepper } from '../../shared/quantity-stepper/quantity-stepper';

interface StockState {
  label: string;
  detail: string;
  classes: string;
  dot: string;
}

@Component({
  selector: 'app-product-detail',
  imports: [RouterLink, NgIcon, ProductArt, ProductCard, QuantityStepper, EmptyState],
  providers: [
    provideIcons({
      lucideChevronRight,
      lucideLoaderCircle,
      lucideRefreshCw,
      lucideShieldCheck,
      lucideShoppingBag,
      lucideTruck,
      lucideZap,
    }),
  ],
  templateUrl: './product-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailPage {
  /** Bound automatically from the `:id` route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly catalogApi = inject(CatalogApiService);
  private readonly cartStore = inject(CartStore);
  private readonly authStore = inject(AuthStore);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private requestToken = 0;
  private resumeBuyNow: boolean;


  protected readonly product = signal<Product | null>(null);
  protected readonly related = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notFound = signal(false);
  protected readonly quantity = signal(1);

  protected readonly maxQuantity = computed(() =>
    Math.max(1, this.product()?.stockQuantity ?? 1),
  );
  protected readonly price = computed(() => formatBRL(this.product()?.price ?? 0));
  protected readonly installment = computed(() =>
    installments(this.product()?.price ?? 0, 12),
  );
  protected readonly subtotal = computed(() =>
    formatBRL(Number(this.product()?.price ?? 0) * this.quantity()),
  );
  protected readonly isPending = computed(
    () =>
      this.cartStore.mutating() &&
      this.cartStore.pendingProductId() === this.product()?.id,
  );
  protected readonly canBuy = computed(
    () => (this.product()?.stockQuantity ?? 0) > 0 && !this.isPending(),
  );

  protected readonly stockState = computed<StockState | null>(() => {
    const product = this.product();
    if (!product) {
      return null;
    }
    if (product.stockQuantity <= 0) {
      return {
        label: 'Produto esgotado',
        detail: 'novas unidades em breve',
        classes:
          'inline-flex flex-wrap items-center gap-2 rounded-full bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700',
        dot: 'h-2 w-2 rounded-full bg-rose-500',
      };
    }
    if (product.stockQuantity <= 5) {
      return {
        label: `Últimas ${product.stockQuantity} unidades`,
        detail: 'corra que está acabando',
        classes:
          'inline-flex flex-wrap items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800',
        dot: 'h-2 w-2 rounded-full bg-amber-500',
      };
    }
    return {
      label: 'Em estoque',
      detail: `${product.stockQuantity} unidades disponíveis`,
      classes:
        'inline-flex flex-wrap items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700',
      dot: 'h-2 w-2 rounded-full bg-emerald-500',
    };
  });

  constructor() {
    this.resumeBuyNow =
      this.route.snapshot.queryParamMap.get('comprar') === '1' && this.authStore.isAuthenticated();

    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });

    effect(() => {
      const product = this.product();
      if (!product || !this.resumeBuyNow) {
        return;
      }
      this.resumeBuyNow = false;
      untracked(() => {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { comprar: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        this.completeBuyNow(product);
      });
    });

    this.destroyRef.onDestroy(() => {
      this.requestToken++;
    });
  }

  private load(id: number): void {
    const token = ++this.requestToken;
    this.error.set(null);
    this.notFound.set(false);
    this.product.set(null);
    this.related.set([]);
    this.quantity.set(1);

    if (!Number.isFinite(id) || id <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.loading.set(true);
    this.catalogApi.getProduct(id).subscribe({
      next: (product) => {
        if (token !== this.requestToken) {
          return;
        }
        this.product.set(product);
        this.quantity.set(1);
        this.loading.set(false);
        this.loadRelated(product, token);
      },
      error: (err: unknown) => {
        if (token !== this.requestToken) {
          return;
        }
        this.loading.set(false);
        if (getErrorStatus(err) === 404) {
          this.notFound.set(true);
        } else {
          this.error.set(getErrorMessage(err));
        }
      },
    });
  }

  private loadRelated(product: Product, token: number): void {
    this.catalogApi
      .getProducts({
        categoryId: product.categoryId,
        page: 0,
        size: 4,
        sort: 'name,asc',
      })
      .subscribe({
        next: (page) => {
          if (token !== this.requestToken) {
            return;
          }
          this.related.set(
            page.content.filter((item) => item.id !== product.id).slice(0, 4),
          );
        },
        error: () => {
          if (token === this.requestToken) {
            this.related.set([]);
          }
        },
      });
  }

  protected reload(): void {
    this.load(Number(this.id()));
  }

  protected addToCart(): void {
    const product = this.product();
    if (!product || !this.canBuy()) {
      return;
    }
    this.cartStore.addItem(product, this.quantity());
  }

  protected buyNow(): void {
    const product = this.product();
    if (!product || !this.canBuy()) {
      return;
    }
    if (!this.authStore.isAuthenticated()) {
      this.notify.info('Entre na sua conta para finalizar sua compra.');
      void this.router.navigate(['/entrar'], {
        queryParams: { redirect: `/produtos/${product.id}?comprar=1` },
      });
      return;
    }
    this.completeBuyNow(product);
  }

  private completeBuyNow(product: Product): void {
    if (product.stockQuantity <= 0) {
      return;
    }
    this.cartStore.addItem(product, this.quantity(), {
      onSuccess: () => {
        void this.router.navigate(['/carrinho']);
      },
    });
  }
}
