import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { Category, PageResponse, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { CatalogPage } from './catalog';

const categories: Category[] = [
  { id: 1, name: 'Eletrônicos', slug: 'eletronicos', description: null },
  { id: 2, name: 'Livros', slug: 'livros', description: null },
];

function product(id: number): Product {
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
  };
}

function page(content: Product[]): PageResponse<Product> {
  return {
    content,
    page: 1,
    size: 9,
    totalElements: 12,
    totalPages: 2,
    last: false,
  };
}

interface CatalogComponent {
  categories: () => Category[];
  products: () => Product[];
  loading: () => boolean;
  error: () => string | null;
  query: WritableSignal<{
    categoryId: number | null;
    name: string;
    page: number;
    sort: string;
    size: number;
  }>;
  searchInput: () => string;
  activeCategoryName: () => string | null;
  hasActiveFilters: () => boolean;
  totalElements: () => number;
  onSearchInput: (event: Event) => void;
  clearName: () => void;
  selectCategory: (id: number | null) => void;
  onSortChange: (event: Event) => void;
  clearFilters: () => void;
  goToPage: (page: number) => void;
  reload: () => void;
}

describe('CatalogPage', () => {
  let api: {
    getCategories: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = { getCategories: vi.fn(), getProducts: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'produtos', component: CatalogPage }]),
        { provide: CatalogApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads categories and products from query params', async () => {
    api.getCategories.mockReturnValue(of(categories));
    api.getProducts.mockReturnValue(of(page([product(1), product(2)])));
    const harness = await RouterTestingHarness.create();

    const instance = await harness.navigateByUrl(
      '/produtos?name=clean&categoryId=1&sort=price,asc&page=1',
      CatalogPage,
    );
    const component = instance as unknown as CatalogComponent;

    expect(api.getCategories).toHaveBeenCalledTimes(1);
    expect(api.getProducts).toHaveBeenCalledWith({
      categoryId: 1,
      name: 'clean',
      page: 1,
      sort: 'price,asc',
      size: 9,
    });
    expect(component.categories()).toEqual(categories);
    expect(component.products().length).toBe(2);
    expect(component.query()).toEqual({
      categoryId: 1,
      name: 'clean',
      page: 1,
      sort: 'price,asc',
      size: 9,
    });
    expect(component.searchInput()).toBe('clean');
    expect(component.activeCategoryName()).toBe('Eletrônicos');
    expect(component.hasActiveFilters()).toBe(true);
    expect(component.totalElements()).toBe(12);
    expect(component.loading()).toBe(false);
    expect(component.error()).toBeNull();
    expect(harness.fixture.nativeElement.textContent).toContain('Produto 1');
  });

  it('normalizes invalid query params and handles request errors', async () => {
    api.getCategories.mockReturnValue(throwError(() => new Error('offline')));
    api.getProducts
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of(page([product(5)])));
    const harness = await RouterTestingHarness.create();

    const instance = await harness.navigateByUrl(
      '/produtos?categoryId=abc&page=-2&sort=price,desc',
      CatalogPage,
    );
    const component = instance as unknown as CatalogComponent;

    expect(component.query()).toEqual({
      categoryId: null,
      name: '',
      page: 0,
      sort: 'price,desc',
      size: 9,
    });
    expect(component.categories()).toEqual([]);
    expect(component.products()).toEqual([]);
    expect(component.error()).toBe('offline');
    expect(component.totalElements()).toBe(0);

    component.reload();
    harness.fixture.detectChanges();
    expect(component.products().length).toBe(1);
    expect(component.error()).toBeNull();
  });

  it('updates the URL when filters, sorting and pagination change', async () => {
    api.getCategories.mockReturnValue(of(categories));
    api.getProducts.mockReturnValue(of(page([product(1)])));
    const harness = await RouterTestingHarness.create();
    const instance = await harness.navigateByUrl('/produtos?categoryId=1&page=1', CatalogPage);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = instance as unknown as CatalogComponent;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    component.selectCategory(2);
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { categoryId: 2 },
      replaceUrl: true,
    });

    component.onSortChange({ target: { value: 'price,desc' } } as unknown as Event);
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { categoryId: 1, sort: 'price,desc' },
      replaceUrl: true,
    });

    component.goToPage(0);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    component.selectCategory(1);
    component.clearFilters();
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: {},
    });
  });

  it('debounces catalog search and clears the search input', async () => {
    vi.useFakeTimers();
    api.getCategories.mockReturnValue(of(categories));
    api.getProducts.mockReturnValue(of(page([product(1)])));
    const harness = await RouterTestingHarness.create();
    const instance = await harness.navigateByUrl('/produtos', CatalogPage);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = instance as unknown as CatalogComponent;

    component.onSearchInput({ target: { value: '  fone  ' } } as unknown as Event);
    expect(component.searchInput()).toBe('  fone  ');
    vi.advanceTimersByTime(200);
    component.onSearchInput({ target: { value: 'fone' } } as unknown as Event);
    vi.advanceTimersByTime(379);
    expect(navigate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { name: 'fone' },
      replaceUrl: true,
    });

    navigate.mockClear();
    component.query.set({ ...component.query(), name: 'fone' });
    component.onSearchInput({ target: { value: 'fone' } } as unknown as Event);
    vi.advanceTimersByTime(380);
    expect(navigate).not.toHaveBeenCalled();

    component.onSearchInput({ target: { value: 'abc' } } as unknown as Event);
    component.clearName();
    vi.advanceTimersByTime(500);
    expect(component.searchInput()).toBe('');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: {},
      replaceUrl: true,
    });
  });
});
