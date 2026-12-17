import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight } from '@ng-icons/lucide';

@Component({
  selector: 'app-pagination',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalPages() > 1) {
      <nav class="mt-10 flex items-center justify-center gap-1.5" aria-label="Paginação">
        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
          [disabled]="page() === 0"
          (click)="go(page() - 1)"
          aria-label="Página anterior"
        >
          <ng-icon name="lucideChevronLeft" size="18" />
        </button>

        @for (item of pages(); track $index) {
          @if (item === -1) {
            <span class="flex h-10 w-8 items-center justify-center text-sm text-slate-400">
              …
            </span>
          } @else {
            <button
              type="button"
              [class]="pageButtonClass(item)"
              [attr.aria-current]="item === page() ? 'page' : null"
              (click)="go(item)"
            >
              {{ item + 1 }}
            </button>
          }
        }

        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
          [disabled]="last()"
          (click)="go(page() + 1)"
          aria-label="Próxima página"
        >
          <ng-icon name="lucideChevronRight" size="18" />
        </button>
      </nav>
    }
  `,
})
export class Pagination {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly last = input(false);
  readonly pageChange = output<number>();

  protected readonly pages = computed<number[]>(() => {
    const total = this.totalPages();
    const current = this.page();
    if (total <= 7) {
      return Array.from({ length: total }, (_, index) => index);
    }
    const result: number[] = [0];
    const start = Math.max(1, Math.min(current - 1, total - 4));
    const end = Math.min(total - 2, Math.max(current + 1, 3));
    if (start > 1) {
      result.push(-1);
    }
    for (let i = start; i <= end; i++) {
      result.push(i);
    }
    if (end < total - 2) {
      result.push(-1);
    }
    result.push(total - 1);
    return result;
  });

  protected pageButtonClass(item: number): string {
    const base = 'h-10 min-w-10 rounded-xl px-3 text-sm font-semibold transition';
    if (item === this.page()) {
      return `${base} bg-slate-900 text-white shadow-lg shadow-slate-900/20`;
    }
    return `${base} border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600`;
  }

  protected go(target: number): void {
    if (target < 0 || target >= this.totalPages() || target === this.page()) {
      return;
    }
    this.pageChange.emit(target);
  }
}
