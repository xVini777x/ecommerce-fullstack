import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMinus, lucidePlus } from '@ng-icons/lucide';

@Component({
  selector: 'app-quantity-stepper',
  imports: [NgIcon],
  providers: [provideIcons({ lucideMinus, lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 transition"
      [class.opacity-60]="disabled()"
    >
      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        [disabled]="disabled() || value() <= min()"
        (click)="step(-1)"
        aria-label="Diminuir quantidade"
      >
        <ng-icon name="lucideMinus" size="16" />
      </button>
      <span class="w-8 text-center text-sm font-bold text-slate-900">{{ value() }}</span>
      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        [disabled]="disabled() || value() >= max()"
        (click)="step(1)"
        aria-label="Aumentar quantidade"
      >
        <ng-icon name="lucidePlus" size="16" />
      </button>
    </div>
  `,
})
export class QuantityStepper {
  readonly value = input.required<number>();
  readonly min = input(1);
  readonly max = input(99);
  readonly disabled = input(false);
  readonly valueChange = output<number>();

  protected step(delta: number): void {
    const next = Math.min(this.max(), Math.max(this.min(), this.value() + delta));
    if (next !== this.value()) {
      this.valueChange.emit(next);
    }
  }
}
