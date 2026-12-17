import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-empty-state',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/70 px-6 py-14 text-center"
    >
      <div
        class="flex h-20 w-20 items-center justify-center rounded-3xl bg-linear-to-br from-indigo-50 to-fuchsia-50 text-4xl ring-1 ring-indigo-100"
      >
        {{ emoji() }}
      </div>
      <h3 class="mt-5 text-xl font-extrabold tracking-tight text-slate-900">{{ title() }}</h3>
      @if (description()) {
        <p class="mt-2 max-w-md text-sm leading-relaxed text-slate-500">{{ description() }}</p>
      }
      <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
        @if (actionLabel() && actionLink()) {
          <a
            class="btn btn-primary"
            [routerLink]="actionLink()!"
            [queryParams]="actionQueryParams() ?? {}"
          >
            {{ actionLabel() }}
          </a>
        }
        <ng-content />
      </div>
    </div>
  `,
})
export class EmptyState {
  readonly emoji = input('🛍️');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input<string | null>(null);
  readonly actionLink = input<string | null>(null);
  readonly actionQueryParams = input<Record<string, string | number> | null>(null);
}
