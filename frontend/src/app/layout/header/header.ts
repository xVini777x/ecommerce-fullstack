import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronDown,
  lucideLayoutGrid,
  lucideLogIn,
  lucideLogOut,
  lucideMenu,
  lucidePackage,
  lucideSearch,
  lucideSettings,
  lucideShieldCheck,
  lucideShoppingBag,
  lucideSparkles,
  lucideTruck,
  lucideUserPlus,
  lucideX,
} from '@ng-icons/lucide';
import { AuthStore } from '../../core/stores/auth.store';
import { CartStore } from '../../core/stores/cart.store';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, NgIcon],
  providers: [
    provideIcons({
      lucideChevronDown,
      lucideLayoutGrid,
      lucideLogIn,
      lucideLogOut,
      lucideMenu,
      lucidePackage,
      lucideSearch,
      lucideSettings,
      lucideShieldCheck,
      lucideShoppingBag,
      lucideSparkles,
      lucideTruck,
      lucideUserPlus,
      lucideX,
    }),
  ],
  templateUrl: './header.html',
  styles: [
    `
      :host {
        display: block;
        position: sticky;
        top: -2.25rem;
        z-index: 50;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  protected readonly auth = inject(AuthStore);
  protected readonly cart = inject(CartStore);
  private readonly router = inject(Router);

  protected readonly mobileOpen = signal(false);
  protected readonly userMenuOpen = signal(false);

  protected readonly cartBadge = computed(() => {
    const total = this.cart.totalItems();
    return total > 99 ? '99+' : String(total);
  });

  protected onSearchSubmit(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const term = input.value.trim();
    input.value = '';
    this.closeMenus();
    void this.router.navigate(['/produtos'], {
      queryParams: term ? { name: term } : {},
    });
  }

  protected toggleMobile(): void {
    this.mobileOpen.update((open) => !open);
    this.userMenuOpen.set(false);
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
    this.mobileOpen.set(false);
  }

  protected closeMenus(): void {
    this.mobileOpen.set(false);
    this.userMenuOpen.set(false);
  }

  protected logout(): void {
    this.closeMenus();
    this.auth.logout();
    void this.router.navigate(['/']);
  }
}
