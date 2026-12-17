import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideCreditCard,
  lucideMail,
  lucideMapPin,
  lucideRefreshCw,
  lucideShieldCheck,
  lucideSparkles,
  lucideTruck,
} from '@ng-icons/lucide';
import { Category } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, NgIcon],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideCreditCard,
      lucideMail,
      lucideMapPin,
      lucideRefreshCw,
      lucideShieldCheck,
      lucideSparkles,
      lucideTruck,
    }),
  ],
  templateUrl: './footer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer implements OnInit {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly notify = inject(NotificationService);

  protected readonly categories = signal<Category[]>([]);
  protected readonly year = new Date().getFullYear();

  ngOnInit(): void {
    this.catalogApi.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: () => this.categories.set([]),
    });
  }

  protected subscribe(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const email = input.value.trim();
    if (!email) {
      return;
    }
    input.value = '';
    this.notify.success('Inscrição confirmada! Em breve você receberá nossas novidades.');
  }
}
