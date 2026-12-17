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
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideSearch, lucideSlidersHorizontal, lucideX } from '@ng-icons/lucide';
import {
  Subject,
  catchError,
  distinctUntilChanged,
  map,
  merge,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { Category, PageResponse, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { getErrorMessage } from '../../core/utils/http-error';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Pagination } from '../../shared/pagination/pagination';
import { ProductCard } from '../../shared/product-card/product-card';

interface CatalogQuery {
  categoryId: number | null;
  name: string;
  page: number;
  sort: string;
  size: number;
}

interface SortOption {
  value: string;
  label: string;
}

const PAGE_SIZE = 9;
const DEFAULT_SORT = 'name,asc';

const SORT_OPTIONS: SortOption[] = [
  { value: 'name,asc', label: 'Nome (A–Z)' },
  { value: 'name,desc', label: 'Nome (Z–A)' },
  { value: 'price,asc', label: 'Menor preço' },
  { value: 'price,desc', label: 'Maior preço' },
  { value: 'createdAt,desc', label: 'Mais recentes' },
];

function sameQuery(a: CatalogQuery, b: CatalogQuery): boolean {
  return (
    a.categoryId === b.categoryId &&
    a.name === b.name &&
    a.page === b.page &&
    a.sort === b.sort &&
    a.size === b.size
  );
}

@Component({
  selector: 'app-catalog',
  imports: [RouterLink, NgIcon, ProductCard, EmptyState, Pagination],
  providers: [provideIcons({ lucideCheck, lucideSearch, lucideSlidersHorizontal, lucideX })],
  templateUrl: './catalog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPage implements OnInit {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload$ = new Subject<void>();
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly sortOptions = SORT_OPTIONS;

  protected readonly categories = signal<Category[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly pageData = signal<Omit<PageResponse<Product>, 'content'> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly filtersOpen = signal(false);
  protected readonly searchInput = signal('');
  protected readonly query = signal<CatalogQuery>({
    categoryId: null,
    name: '',
    page: 0,
    sort: DEFAULT_SORT,
    size: PAGE_SIZE,
  });

  protected readonly activeCategoryName = computed(() => {
    const id = this.query().categoryId;
    if (id === null) {
      return null;
    }
    return this.categories().find((category) => category.id === id)?.name ?? null;
  });

  protected readonly hasActiveFilters = computed(() => {
    const query = this.query();
    return query.name !== '' || query.categoryId !== null || query.sort !== DEFAULT_SORT;
  });

  protected readonly totalElements = computed(() => this.pageData()?.totalElements ?? 0);

  protected readonly visibleCategories = computed(() => {
    const id = this.query().categoryId;
    return this.categories().map((category) => ({
      ...category,
      active: category.id === id,
      buttonClass:
        category.id === id
          ? 'flex w-full items-center justify-between rounded-xl bg-indigo-50 px-3 py-2.5 text-left text-sm font-bold text-indigo-700 transition'
          : 'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900',
    }));
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
      }
      this.reload$.complete();
    });
  }

  ngOnInit(): void {
    this.catalogApi.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: () => this.categories.set([]),
    });

    const paramQuery$ = this.route.queryParamMap.pipe(
      map((params) => this.parseQuery(params)),
      distinctUntilChanged((a, b) => sameQuery(a, b)),
    );

    merge(paramQuery$, this.reload$.pipe(map(() => this.query())))
      .pipe(
        tap((query) => {
          this.query.set(query);
          this.searchInput.set(query.name);
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap((query) =>
          this.catalogApi.getProducts(query).pipe(
            map((page) => ({ page, error: null as string | null })),
            catchError((err: unknown) =>
              of({ page: null, error: getErrorMessage(err) }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ page, error }) => {
        if (page) {
          const { content, ...meta } = page;
          this.products.set(content);
          this.pageData.set(meta);
        } else {
          this.products.set([]);
          this.pageData.set(null);
        }
        this.error.set(error);
        this.loading.set(false);
      });
  }

  private parseQuery(params: ParamMap): CatalogQuery {
    const categoryRaw = params.get('categoryId');
    const categoryId = categoryRaw !== null ? Number(categoryRaw) : null;
    const pageRaw = Number(params.get('page') ?? '0');
    const sortRaw = params.get('sort');
    const sort = SORT_OPTIONS.some((option) => option.value === sortRaw)
      ? (sortRaw as string)
      : DEFAULT_SORT;

    return {
      categoryId: categoryId !== null && Number.isFinite(categoryId) ? categoryId : null,
      name: (params.get('name') ?? '').trim(),
      page: Number.isFinite(pageRaw) && pageRaw >= 0 ? Math.floor(pageRaw) : 0,
      sort,
      size: PAGE_SIZE,
    };
  }

  private applyChange(patch: Partial<CatalogQuery>): void {
    const next: CatalogQuery = { ...this.query(), ...patch };
    const params: Record<string, string | number> = {};
    if (next.name) {
      params['name'] = next.name;
    }
    if (next.categoryId !== null) {
      params['categoryId'] = next.categoryId;
    }
    if (next.sort !== DEFAULT_SORT) {
      params['sort'] = next.sort;
    }
    if (next.page > 0) {
      params['page'] = next.page;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      replaceUrl: true,
    });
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
      if (name !== this.query().name) {
        this.applyChange({ name, page: 0 });
      }
    }, 380);
  }

  protected clearName(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchInput.set('');
    if (this.query().name !== '') {
      this.applyChange({ name: '', page: 0 });
    }
  }

  protected selectCategory(categoryId: number | null): void {
    if (categoryId === this.query().categoryId) {
      return;
    }
    this.applyChange({ categoryId, page: 0 });
  }

  protected onSortChange(event: Event): void {
    const sort = (event.target as HTMLSelectElement).value;
    if (sort !== this.query().sort) {
      this.applyChange({ sort, page: 0 });
    }
  }

  protected clearFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchInput.set('');
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected goToPage(page: number): void {
    this.applyChange({ page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected reload(): void {
    this.reload$.next();
  }
}
