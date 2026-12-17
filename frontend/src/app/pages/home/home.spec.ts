import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Category, PageResponse, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { HomePage } from './home';

vi.mock('swiper', () => ({
  default: class {
    update = vi.fn();
    destroy = vi.fn();
  },
}));
vi.mock('swiper/modules', () => ({ Autoplay: {}, Pagination: {} }));

const categories: Category[] = [
  { id: 1, name: 'Eletrônicos', slug: 'eletronicos', description: 'Tech' },
  { id: 2, name: 'Livros', slug: 'livros', description: null },
];

function product(id: number): Product {
  return {
    id,
    name: `Produto ${id}`,
    description: 'Descrição do produto',
    sku: `SKU-${id}`,
    price: 100 * id,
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
    page: 0,
    size: 8,
    totalElements: content.length,
    totalPages: 1,
    last: true,
  };
}

describe('HomePage', () => {
  let api: {
    getCategories: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = { getCategories: vi.fn(), getProducts: vi.fn() };
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        { provide: CatalogApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('loads categories and featured products', () => {
    api.getCategories.mockReturnValue(of(categories));
    api.getProducts.mockReturnValue(of(page([product(1), product(2)])));

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      categories: () => Category[];
      products: () => Product[];
      heroProducts: () => Product[];
      categoryCards: () => Array<{ id: number; emoji: string; description: string }>;
      loadingCategories: () => boolean;
      loadingProducts: () => boolean;
      error: () => string | null;
    };

    expect(api.getCategories).toHaveBeenCalledTimes(1);
    expect(api.getProducts).toHaveBeenCalledWith({ page: 0, size: 8, sort: 'price,desc' });
    expect(component.categories()).toEqual(categories);
    expect(component.products().length).toBe(2);
    expect(component.heroProducts().length).toBe(2);
    expect(component.categoryCards()[0]?.emoji).toBe('🎧');
    expect(component.categoryCards()[1]?.description).toBe('');
    expect(component.loadingCategories()).toBe(false);
    expect(component.loadingProducts()).toBe(false);
    expect(component.error()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Produto 1');

    fixture.destroy();
  });

  it('handles loading failures and allows retrying products', () => {
    api.getCategories.mockReturnValue(throwError(() => new Error('offline')));
    api.getProducts
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of(page([product(3)])));

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      categories: () => Category[];
      products: () => Product[];
      error: () => string | null;
      loadProducts: () => void;
    };

    expect(component.categories()).toEqual([]);
    expect(component.products()).toEqual([]);
    expect(component.error()).toBe('offline');

    component.loadProducts();
    fixture.detectChanges();
    expect(component.error()).toBeNull();
    expect(component.products().length).toBe(1);
  });

  it('navigates to the books category and scrolls to categories', () => {
    api.getCategories.mockReturnValue(of(categories));
    api.getProducts.mockReturnValue(of(page([])));

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      categories: WritableSignal<Category[]>;
      goToBooks: () => void;
      scrollToCategories: () => void;
    };

    component.goToBooks();
    expect(navigate).toHaveBeenCalledWith(['/produtos'], {
      queryParams: { categoryId: 2 },
    });

    component.categories.set([]);
    component.goToBooks();
    expect(navigate).toHaveBeenLastCalledWith(['/produtos'], { queryParams: {} });

    const fakeElement = document.createElement('div');
    fakeElement.scrollIntoView = vi.fn();
    vi.spyOn(document, 'getElementById').mockReturnValue(fakeElement);
    component.scrollToCategories();
    expect(fakeElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
  });
});
