import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideCreditCard,
  lucideFlame,
  lucideRefreshCw,
  lucideShieldCheck,
  lucideSparkles,
  lucideTruck,
} from '@ng-icons/lucide';
import Swiper from 'swiper';
import { Autoplay, Pagination } from 'swiper/modules';
import { Category, Product } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { formatBRL } from '../../core/utils/format';
import { getErrorMessage } from '../../core/utils/http-error';
import { categoryVisual } from '../../core/utils/product-visual';
import { ProductArt } from '../../shared/product-art/product-art';
import { ProductCard } from '../../shared/product-card/product-card';

interface Benefit {
  icon: string;
  title: string;
  description: string;
}

interface CategoryCard {
  id: number;
  name: string;
  description: string;
  emoji: string;
  classes: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, NgIcon, ProductArt, ProductCard],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideCreditCard,
      lucideFlame,
      lucideRefreshCw,
      lucideShieldCheck,
      lucideSparkles,
      lucideTruck,
    }),
  ],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements OnInit {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly heroSwiper = viewChild<ElementRef<HTMLDivElement>>('heroSwiper');
  private swiper: Swiper | null = null;

  protected readonly categories = signal<Category[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly loadingCategories = signal(true);
  protected readonly loadingProducts = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly formatBRL = formatBRL;

  protected readonly heroProducts = computed(() => this.products().slice(0, 4));
  protected readonly featuredProducts = computed(() => this.products());

  protected readonly categoryCards = computed<CategoryCard[]>(() =>
    this.categories().map((category) => {
      const visual = categoryVisual(category.slug || category.name);
      return {
        id: category.id,
        name: category.name,
        description: category.description ?? '',
        emoji: visual.emoji,
        classes:
          'group relative flex h-48 flex-col justify-between overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-slate-900/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl sm:h-52 sm:p-6 bg-linear-to-br ' +
          visual.gradient,
      };
    }),
  );

  protected readonly benefits: Benefit[] = [
    {
      icon: 'lucideTruck',
      title: 'Frete grátis',
      description: 'Em compras acima de R$ 299 para todo o Brasil.',
    },
    {
      icon: 'lucideShieldCheck',
      title: 'Compra 100% segura',
      description: 'Seus dados e pagamentos sempre protegidos.',
    },
    {
      icon: 'lucideCreditCard',
      title: 'Parcele em até 12x',
      description: 'No cartão, sem burocracia e sem juros.',
    },
    {
      icon: 'lucideRefreshCw',
      title: 'Troca facilitada',
      description: 'Até 30 dias para trocar o seu produto.',
    },
  ];

  constructor() {
    afterRenderEffect(() => {
      const container = this.heroSwiper()?.nativeElement;
      const slides = this.heroProducts();
      if (!container || slides.length === 0) {
        return;
      }
      if (this.swiper) {
        this.swiper.update();
        return;
      }
      const paginationEl =
        container.querySelector<HTMLElement>('.swiper-pagination') ?? undefined;
      this.swiper = new Swiper(container, {
        modules: [Autoplay, Pagination],
        slidesPerView: 1,
        spaceBetween: 24,
        loop: slides.length > 1,
        speed: 650,
        grabCursor: true,
        watchOverflow: true,
        autoplay:
          slides.length > 1
            ? { delay: 4200, disableOnInteraction: false, pauseOnMouseEnter: true }
            : false,
        pagination: paginationEl ? { el: paginationEl, clickable: true } : undefined,
      });
    });

    this.destroyRef.onDestroy(() => {
      this.swiper?.destroy(true, true);
      this.swiper = null;
    });
  }

  ngOnInit(): void {
    this.loadCategories();
    this.loadProducts();
  }

  private loadCategories(): void {
    this.loadingCategories.set(true);
    this.catalogApi.getCategories().subscribe({
      next: (categories) => {
        this.categories.set(categories);
        this.loadingCategories.set(false);
      },
      error: () => {
        this.categories.set([]);
        this.loadingCategories.set(false);
      },
    });
  }

  protected loadProducts(): void {
    this.loadingProducts.set(true);
    this.error.set(null);
    this.catalogApi.getProducts({ page: 0, size: 8, sort: 'price,desc' }).subscribe({
      next: (page) => {
        this.products.set(page.content);
        this.loadingProducts.set(false);
      },
      error: (err: unknown) => {
        this.error.set(getErrorMessage(err));
        this.loadingProducts.set(false);
      },
    });
  }

  protected scrollToCategories(): void {
    document.getElementById('categorias')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected goToBooks(): void {
    const books = this.categories().find((category) => {
      const key = `${category.slug} ${category.name}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return key.includes('livro');
    });
    void this.router.navigate(['/produtos'], {
      queryParams: books ? { categoryId: books.id } : {},
    });
  }
}
