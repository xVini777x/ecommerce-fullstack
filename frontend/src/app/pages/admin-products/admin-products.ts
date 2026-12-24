import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideLayoutGrid,
  lucideLoaderCircle,
  lucidePackage,
  lucidePackageX,
  lucidePencil,
  lucidePlus,
  lucideRefreshCw,
  lucideSearch,
  lucideSparkles,
  lucideTag,
  lucideTrash2,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { Category, PageResponse, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { formatBRL } from '../../core/utils/format';
import { getErrorMessage } from '../../core/utils/http-error';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Pagination } from '../../shared/pagination/pagination';
import { ProductArt } from '../../shared/product-art/product-art';
import { ProductFormDialog, ProductFormDialogData } from './product-form-dialog';

const PAGE_SIZE = 6;

interface AdminFilters {
  name: string;
  categoryId: number | null;
}

interface InventoryStats {
  total: number;
  lowStock: number;
  outOfStock: number;
}

interface ProductRow {
  product: Product;
  priceLabel: string;
  stockLabel: string;
  stockClass: string;
  deleting: boolean;
  busy: boolean;
}

interface StatCard {
  label: string;
  hint: string;
  value: number;
  icon: string;
  iconClass: string;
}

@Component({
  selector: 'app-admin-products',
  imports: [RouterLink, NgIcon, ProductArt, EmptyState, Pagination],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideLayoutGrid,
      lucideLoaderCircle,
      lucidePackage,
      lucidePackageX,
      lucidePencil,
      lucidePlus,
      lucideRefreshCw,
      lucideSearch,
      lucideSparkles,
      lucideTag,
      lucideTrash2,
      lucideTriangleAlert,
      lucideX,
    }),
  ],
  templateUrl: './admin-products.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProductsPage implements OnInit {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  private requestToken = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly categories = signal<Category[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly pageData = signal<Omit<PageResponse<Product>, 'content'> | null>(null);
  protected readonly stats = signal<InventoryStats>({ total: 0, lowStock: 0, outOfStock: 0 });
  protected readonly statsLoading = signal(true);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly deletingId = signal<number | null>(null);
  protected readonly filters = signal<AdminFilters>({ name: '', categoryId: null });
  protected readonly searchInput = signal('');
  protected readonly page = signal(0);

  protected readonly totalElements = computed(() => this.pageData()?.totalElements ?? 0);

  protected readonly hasFilters = computed(() => {
    const filters = this.filters();
    return filters.name !== '' || filters.categoryId !== null;
  });

  protected readonly rows = computed<ProductRow[]>(() => {
    const deletingId = this.deletingId();
    return this.products().map((product) => {
      const stock = product.stockQuantity;
      let stockLabel = `${stock} un.`;
      let stockClass = 'chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100';
      if (stock === 0) {
        stockLabel = 'Esgotado';
        stockClass = 'chip bg-rose-50 text-rose-700 ring-1 ring-rose-100';
      } else if (stock <= 5) {
        stockLabel = `${stock} un. · baixo`;
        stockClass = 'chip bg-amber-50 text-amber-700 ring-1 ring-amber-100';
      }
      return {
        product,
        priceLabel: formatBRL(product.price),
        stockLabel,
        stockClass,
        deleting: deletingId === product.id,
        busy: deletingId !== null,
      };
    });
  });

  protected readonly statCards = computed<StatCard[]>(() => {
    const stats = this.stats();
    return [
      {
        label: 'Produtos cadastrados',
        hint: 'no catálogo',
        value: stats.total,
        icon: 'lucidePackage',
        iconClass: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
      },
      {
        label: 'Categorias ativas',
        hint: 'para organizar',
        value: this.categories().length,
        icon: 'lucideLayoutGrid',
        iconClass: 'bg-violet-50 text-violet-600 ring-violet-100',
      },
      {
        label: 'Estoque baixo',
        hint: '5 unidades ou menos',
        value: stats.lowStock,
        icon: 'lucideTriangleAlert',
        iconClass: 'bg-amber-50 text-amber-600 ring-amber-100',
      },
      {
        label: 'Esgotados',
        hint: 'sem estoque',
        value: stats.outOfStock,
        icon: 'lucidePackageX',
        iconClass: 'bg-rose-50 text-rose-600 ring-rose-100',
      },
    ];
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
      }
      this.requestToken++;
    });
  }

  ngOnInit(): void {
    this.catalogApi.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: () => this.categories.set([]),
    });
    this.loadStats();
    this.load(0);
  }

  private load(page: number): void {
    const token = ++this.requestToken;
    const { name, categoryId } = this.filters();
    this.loading.set(true);
    this.error.set(null);

    this.catalogApi
      .getProducts({ name, categoryId, page, size: PAGE_SIZE, sort: 'name,asc' })
      .subscribe({
        next: (response) => {
          if (token !== this.requestToken) {
            return;
          }
          if (response.content.length === 0 && response.page > 0 && response.totalPages > 0) {
            this.load(response.totalPages - 1);
            return;
          }
          const { content, ...meta } = response;
          this.products.set(content);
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

  private loadStats(): void {
    this.catalogApi.getProducts({ page: 0, size: 1000, sort: 'name,asc' }).subscribe({
      next: (response) => {
        const items = response.content;
        this.stats.set({
          total: response.totalElements,
          lowStock: items.filter((item) => item.stockQuantity > 0 && item.stockQuantity <= 5)
            .length,
          outOfStock: items.filter((item) => item.stockQuantity === 0).length,
        });
        this.statsLoading.set(false);
      },
      error: () => this.statsLoading.set(false),
    });
  }

  private reload(): void {
    this.load(this.page());
    this.loadStats();
  }

  protected refresh(): void {
    this.reload();
  }

  protected onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchInput.set(value);
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      const name = value.trim();
      if (name !== this.filters().name) {
        this.filters.update((filters) => ({ ...filters, name }));
        this.load(0);
      }
    }, 350);
  }

  protected clearSearch(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchInput.set('');
    if (this.filters().name !== '') {
      this.filters.update((filters) => ({ ...filters, name: '' }));
      this.load(0);
    }
  }

  protected onCategoryChange(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    const categoryId = raw ? Number(raw) : null;
    if (categoryId !== this.filters().categoryId) {
      this.filters.update((filters) => ({ ...filters, categoryId }));
      this.load(0);
    }
  }

  protected clearFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchInput.set('');
    this.filters.set({ name: '', categoryId: null });
    this.load(0);
  }

  protected goToPage(target: number): void {
    this.load(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected openCreate(): void {
    if (this.categories().length === 0) {
      this.notify.info('As categorias ainda não foram carregadas. Tente novamente em instantes.');
      return;
    }
    const ref = this.dialog.open<ProductFormDialog, ProductFormDialogData, Product>(
      ProductFormDialog,
      {
        data: { categories: this.categories(), product: null },
        panelClass: 'vnm-dialog',
        width: '680px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.notify.success(`Produto "${saved.name}" cadastrado com sucesso!`);
          this.reload();
        }
      });
  }

  protected openEdit(product: Product): void {
    const ref = this.dialog.open<ProductFormDialog, ProductFormDialogData, Product>(
      ProductFormDialog,
      {
        data: { categories: this.categories(), product },
        panelClass: 'vnm-dialog',
        width: '680px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.notify.success(`Produto "${saved.name}" atualizado com sucesso!`);
          this.reload();
        }
      });
  }

  protected deleteProduct(product: Product): void {
    if (this.deletingId() !== null) {
      return;
    }
    const data: ConfirmDialogData = {
      title: 'Excluir produto?',
      message: `"${product.name}" será removido permanentemente do catálogo. Essa ação não pode ser desfeita.`,
      confirmLabel: 'Excluir produto',
      cancelLabel: 'Cancelar',
      danger: true,
      emoji: '🗑️',
    };
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data,
      panelClass: 'vnm-dialog',
      width: '440px',
      maxWidth: '95vw',
    });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed !== true) {
          return;
        }
        this.deletingId.set(product.id);
        this.catalogApi.deleteProduct(product.id).subscribe({
          next: () => {
            this.deletingId.set(null);
            this.notify.success(`Produto "${product.name}" excluído do catálogo.`);
            this.reload();
          },
          error: (err: unknown) => {
            this.deletingId.set(null);
            this.notify.error(`Não foi possível excluir o produto: ${getErrorMessage(err)}`);
          },
        });
      });
  }
}
