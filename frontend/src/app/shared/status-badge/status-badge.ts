import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ORDER_STATUS_META, OrderStatus } from '../../core/models/order.models';

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="badgeClass()">
      <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
      {{ meta().label }}
    </span>
  `,
})
export class StatusBadge {
  readonly status = input.required<OrderStatus>();

  protected readonly meta = computed(() => ORDER_STATUS_META[this.status()]);
  protected readonly badgeClass = computed(() => `chip ${this.meta().badgeClass}`);
}
