import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Category, PageResponse, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { AdminProductsPage } from './admin-products';

const categories: Category[] = [
  { id: 1, name: 'Eletrônicos', slug: 'eletronicos', description: null },
  { id: 2, name: 'Livros', slug: 'livros', description: null },
];

function product(id: number, overrides: Partial<Product> = {}): Product {
  return {
    id,
    name: `Produto ${id}`,
    description: 'Descrição',
    sku: `SKU-${id}`,
    price: 100,
    stockQuantity: 10,
    categoryId: 1,
    categoryName: 'Eletrônicos',
    createdAt: '2026-01-01T00:00:00',
    updatedAt: '2026-01-01T00:00:00',
    ...overrides,
  };
}

function page(
  content: Product[],
  meta: Partial<Omit<PageResponse<Product>, 'content'>> = {},
): PageResponse<Product> {
  return {
    content,
    page: meta.page ?? 0,
    size: meta.size ?? 6,
    totalElements: meta.totalElements ?? content.length,
    totalPages: meta.totalPages ?? 1,
    last: meta.last ?? true,
  };
}

interface AdminComponent {
  categories: ReturnType<typeof signal<Category[]>>;
  products: ReturnType<typeof signal<Product[]>>;
  stats: ReturnType<typeof signal<{ total: number; lowStock: number; outOfStock: number }>>;
  statsLoading: ReturnType<typeof signal<boolean>>;
  loading: ReturnType<typeof signal<boolean>>;
  error: ReturnType<typeof signal<string | null>>;
  deletingId: ReturnType<typeof signal<number | null>>;
  filters: ReturnType<
    typeof signal<{ name: string; categoryId: number | null }>
  >;
  searchInput: ReturnType<typeof signal<string>>;
  page: ReturnType<typeof signal<number>>;
  totalElements: () => number;
  hasFilters: () => boolean;
  rows: () => Array<{
    product: Product;
    priceLabel: string;
    stockLabel: string;
    stockClass: string;
    deleting: boolean;
    busy: boolean;
  }>;
  statCards: () => Array<{ label: string; value: number }>;
  refresh: () => void;
  onSearchInput: (event: Event) => void;
  clearSearch: () => void;
  onCategoryChange: (event: Event) => void;
  clearFilters: () => void;
  goToPage: (page: number) => void;
  openCreate: () => void;
  openEdit: (product: Product) => void;
  deleteProduct: (product: Product) => void;
}

function setup() {
  const catalog = {
    getCategories: vi.fn(),
    getProducts: vi.fn(),
    deleteProduct: vi.fn(),
  };
  const dialogQueue: Array<{ afterClosed: () => Observable<unknown> }> = [];
  const dialog = {
    open: vi.fn(() => {
      const next = dialogQueue.shift();
      if (!next) {
        throw new Error('No dialog stub configured');
      }
      return next;
    }),
  };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  TestBed.configureTestingModule({
    imports: [AdminProductsPage],
    providers: [
      provideRouter([]),
      { provide: CatalogApiService, useValue: catalog },
      { provide: MatDialog, useValue: dialog },
      { provide: NotificationService, useValue: notify },
    ],
  });
  return { catalog, dialog, dialogQueue, notify };
}

function stubPage(catalog: ReturnType<typeof setup>['catalog'], products: Product[]) {
  catalog.getCategories.mockReturnValue(of(categories));
  catalog.getProducts.mockImplementation((query: { size?: number }) => {
    if (query.size === 1000) {
      return of(page(products, { size: 1000, totalElements: products.length }));
    }
    return of(page(products, { totalElements: products.length, totalPages: 2, last: false }));
  });
}

function render() {
  const fixture = TestBed.createComponent(AdminProductsPage);
  fixture.detectChanges();
  return {
    fixture,
    component: fixture.componentInstance as unknown as AdminComponent,
  };
}

describe('AdminProductsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads products, categories and inventory stats', () => {
    const { catalog } = setup();
    const items = [
      product(1, { stockQuantity: 0 }),
      product(2, { stockQuantity: 3 }),
      product(3, { stockQuantity: 20 }),
    ];
    stubPage(catalog, items);
    const { component, fixture } = render();

    expect(catalog.getCategories).toHaveBeenCalledTimes(1);
    expect(catalog.getProducts).toHaveBeenCalledWith({
      name: '',
      categoryId: null,
      page: 0,
      size: 6,
      sort: 'name,asc',
    });
    expect(component.loading()).toBe(false);
    expect(component.statsLoading()).toBe(false);
    expect(component.products().length).toBe(3);
    expect(component.totalElements()).toBe(3);
    expect(component.stats()).toEqual({ total: 3, lowStock: 1, outOfStock: 1 });
    expect(component.statCards().find((card) => card.label === 'Categorias ativas')?.value).toBe(2);

    const rows = component.rows();
    expect(rows[0]?.stockLabel).toBe('Esgotado');
    expect(rows[0]?.stockClass).toContain('rose');
    expect(rows[1]?.stockLabel).toBe('3 un. · baixo');
    expect(rows[1]?.stockClass).toContain('amber');
    expect(rows[2]?.stockLabel).toBe('20 un.');
    expect(rows[2]?.priceLabel).toMatch(/R\$\s?100,00/);

    component.deletingId.set(2);
    expect(component.rows()[1]?.deleting).toBe(true);
    expect(component.rows()[0]?.busy).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Produto 1');
  });

  it('reports request errors and caps stats loading when stats fail', () => {
    const { catalog } = setup();
    catalog.getCategories.mockReturnValue(throwError(() => new Error('categories down')));
    catalog.getProducts
      .mockReturnValueOnce(throwError(() => new Error('stats down')))
      .mockReturnValueOnce(throwError(() => new Error('falha na listagem')));
    const { component } = render();

    expect(component.categories()).toEqual([]);
    expect(component.statsLoading()).toBe(false);
    expect(component.loading()).toBe(false);
    expect(component.error()).toBe('falha na listagem');
  });

  it('debounces search and applies category filters', () => {
    vi.useFakeTimers();
    const { catalog } = setup();
    const items = [product(1)];
    stubPage(catalog, items);
    const { component } = render();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const callsBefore = catalog.getProducts.mock.calls.length;

    component.onSearchInput({ target: { value: '  clean ' } } as unknown as Event);
    expect(component.searchInput()).toBe('  clean ');
    vi.advanceTimersByTime(349);
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore);
    vi.advanceTimersByTime(1);
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 1);
    expect(catalog.getProducts).toHaveBeenLastCalledWith({
      name: 'clean',
      categoryId: null,
      page: 0,
      size: 6,
      sort: 'name,asc',
    });
    expect(component.filters()).toEqual({ name: 'clean', categoryId: null });
    expect(component.hasFilters()).toBe(true);

    component.onSearchInput({ target: { value: 'clean' } } as unknown as Event);
    vi.advanceTimersByTime(350);
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 1);

    component.onSearchInput({ target: { value: 'abc' } } as unknown as Event);
    component.clearSearch();
    vi.advanceTimersByTime(500);
    expect(component.searchInput()).toBe('');
    expect(component.filters().name).toBe('');
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 2);

    component.onCategoryChange({ target: { value: '2' } } as unknown as Event);
    expect(component.filters().categoryId).toBe(2);
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 3);

    component.onCategoryChange({ target: { value: '2' } } as unknown as Event);
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 3);

    component.onCategoryChange({ target: { value: '' } } as unknown as Event);
    expect(component.filters().categoryId).toBeNull();
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 4);

    component.onSearchInput({ target: { value: 'x' } } as unknown as Event);
    component.clearFilters();
    vi.advanceTimersByTime(500);
    expect(component.filters()).toEqual({ name: '', categoryId: null });
    expect(component.searchInput()).toBe('');
    expect(catalog.getProducts).toHaveBeenCalledTimes(callsBefore + 5);

    component.goToPage(1);
    expect(catalog.getProducts).toHaveBeenLastCalledWith({
      name: '',
      categoryId: null,
      page: 1,
      size: 6,
      sort: 'name,asc',
    });
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    vi.useRealTimers();
  });

  it('falls back to the last page when the current page becomes empty', () => {
    const { catalog } = setup();
    const items = [product(1)];
    catalog.getCategories.mockReturnValue(of(categories));
    catalog.getProducts.mockImplementation((query: { size?: number; page?: number }) => {
      if (query.size === 1000) {
        return of(page(items, { size: 1000, totalElements: 1 }));
      }
      if (query.page === 0) {
        return of(page(items, { page: 0, totalPages: 3, totalElements: 13 }));
      }
      if (query.page === 2) {
        return of(page(items, { page: 1, totalPages: 3, totalElements: 13 }));
      }
      return of(page([], { page: 1, totalPages: 3, totalElements: 13 }));
    });
    const { component } = render();

    component.goToPage(1);

    expect(catalog.getProducts).toHaveBeenLastCalledWith({
      name: '',
      categoryId: null,
      page: 2,
      size: 6,
      sort: 'name,asc',
    });
  });

  it('ignores stale responses from superseded requests', () => {
    const { catalog } = setup();
    const first$ = new Subject<PageResponse<Product>>();
    const second$ = new Subject<PageResponse<Product>>();
    const stats$ = new Subject<PageResponse<Product>>();
    const stats2$ = new Subject<PageResponse<Product>>();
    catalog.getCategories.mockReturnValue(of(categories));
    let pageCalls = 0;
    let statsCalls = 0;
    catalog.getProducts.mockImplementation((query: { size?: number }) => {
      if (query.size === 1000) {
        return statsCalls++ === 0 ? stats$.asObservable() : stats2$.asObservable();
      }
      return pageCalls++ === 0 ? first$.asObservable() : second$.asObservable();
    });
    const { component } = render();

    component.refresh();
    const stale = [product(1)];
    second$.next(page([product(2)]));
    second$.complete();
    first$.next(page(stale));
    first$.complete();
    stats$.next(page(stale, { size: 1000 }));
    stats$.complete();
    stats2$.next(page(stale, { size: 1000 }));
    stats2$.complete();

    expect(component.products().map((item) => item.id)).toEqual([2]);
  });

  it('opens the create dialog and reloads after saving', () => {
    const { catalog, dialog, dialogQueue, notify } = setup();
    stubPage(catalog, [product(1)]);
    const closed = new Subject<Product>();
    dialogQueue.push({ afterClosed: () => closed });
    const { component } = render();
    const callsBefore = catalog.getProducts.mock.calls.length;

    component.openCreate();

    expect(dialog.open).toHaveBeenCalledWith(expect.anything(), {
      data: { categories, product: null },
      panelClass: 'vnm-dialog',
      width: '680px',
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });
    closed.next(product(9, { name: 'Novo Produto' }));
    closed.complete();
    expect(notify.success).toHaveBeenCalledWith(
      'Produto "Novo Produto" cadastrado com sucesso!',
    );
    expect(catalog.getProducts.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it('warns when creating before categories are available', () => {
    const { catalog, dialog, notify } = setup();
    catalog.getCategories.mockReturnValue(of([]));
    catalog.getProducts.mockReturnValue(of(page([])));
    const { component } = render();

    component.openCreate();

    expect(dialog.open).not.toHaveBeenCalled();
    expect(notify.info).toHaveBeenCalledWith(
      'As categorias ainda não foram carregadas. Tente novamente em instantes.',
    );
  });

  it('opens the edit dialog with the selected product', () => {
    const { catalog, dialog, dialogQueue, notify } = setup();
    const existing = product(3, { name: 'Notebook' });
    stubPage(catalog, [existing]);
    const closed = new Subject<Product>();
    dialogQueue.push({ afterClosed: () => closed });
    const { component } = render();

    component.openEdit(existing);

    expect(dialog.open).toHaveBeenCalledWith(expect.anything(), {
      data: { categories, product: existing },
      panelClass: 'vnm-dialog',
      width: '680px',
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });
    closed.next({ ...existing, name: 'Notebook Pro' });
    closed.complete();
    expect(notify.success).toHaveBeenCalledWith(
      'Produto "Notebook Pro" atualizado com sucesso!',
    );
  });

  it('deletes a product after confirmation and handles failures', () => {
    const { catalog, dialogQueue, notify } = setup();
    const existing = product(3, { name: 'Notebook' });
    stubPage(catalog, [existing]);
    const confirm$ = new Subject<boolean>();
    dialogQueue.push({ afterClosed: () => confirm$ });
    catalog.deleteProduct.mockReturnValue(of(undefined));
    const { component } = render();

    component.deleteProduct(existing);
    expect(catalog.deleteProduct).not.toHaveBeenCalled();
    confirm$.next(false);
    confirm$.complete();
    expect(catalog.deleteProduct).not.toHaveBeenCalled();

    const second$ = new Subject<boolean>();
    dialogQueue.push({ afterClosed: () => second$ });
    component.deleteProduct(existing);
    second$.next(true);
    second$.complete();
    expect(catalog.deleteProduct).toHaveBeenCalledWith(3);
    expect(component.deletingId()).toBeNull();
    expect(notify.success).toHaveBeenCalledWith(
      'Produto "Notebook" excluído do catálogo.',
    );

    const third$ = new Subject<boolean>();
    dialogQueue.push({ afterClosed: () => third$ });
    catalog.deleteProduct.mockReturnValue(throwError(() => new Error('em uso')));
    component.deleteProduct(existing);
    third$.next(true);
    third$.complete();
    expect(component.deletingId()).toBeNull();
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível excluir o produto: em uso',
    );
  });

  it('ignores delete clicks while another deletion is running', () => {
    const { catalog, dialog } = setup();
    stubPage(catalog, [product(1)]);
    const { component } = render();
    component.deletingId.set(1);

    component.deleteProduct(product(2));

    expect(dialog.open).not.toHaveBeenCalled();
  });
});
