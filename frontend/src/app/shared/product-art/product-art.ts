import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { productVisual } from '../../core/utils/product-visual';

export type ProductArtSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-product-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="wrapperClass()">
      <div class="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/25 blur-2xl"></div>
      <div
        class="absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-slate-950/25 blur-2xl"
      ></div>
      <div
        class="absolute inset-0 opacity-20"
        style="background-image: radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px); background-size: 14px 14px;"
      ></div>
      <span [class]="emojiClass()" aria-hidden="true">{{ visual().emoji }}</span>
      @if (showBrand()) {
        <span
          class="absolute bottom-3 right-4 text-[10px] font-bold uppercase tracking-[0.24em] text-white/50"
        >
          VNM
        </span>
      }
    </div>
  `,
})
export class ProductArt {
  readonly name = input.required<string>();
  readonly categoryName = input<string | null | undefined>(null);
  readonly size = input<ProductArtSize>('md');

  protected readonly visual = computed(() => productVisual(this.name(), this.categoryName()));

  protected readonly wrapperClass = computed(
    () =>
      `relative flex h-full w-full items-center justify-center overflow-hidden bg-linear-to-br ${this.visual().gradient}`,
  );

  protected readonly emojiClass = computed(() => {
    const base =
      'relative select-none drop-shadow-[0_14px_24px_rgba(15,23,42,0.35)] transition-transform duration-500 ease-out group-hover:scale-110';
    switch (this.size()) {
      case 'sm':
        return `${base} text-3xl`;
      case 'lg':
        return `${base} text-7xl sm:text-8xl`;
      default:
        return `${base} text-6xl sm:text-7xl`;
    }
  });

  protected readonly showBrand = computed(() => this.size() !== 'sm');
}
