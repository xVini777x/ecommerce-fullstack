import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthStore } from './core/stores/auth.store';
import { CartStore } from './core/stores/cart.store';
import { Footer } from './layout/footer/footer';
import { Header } from './layout/header/header';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly auth = inject(AuthStore);
  private readonly cart = inject(CartStore);
  private readonly router = inject(Router);

  constructor() {
    let lastPath = this.router.url.split('?')[0];

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const currentPath = this.router.url.split('?')[0];
        if (currentPath !== lastPath) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        lastPath = currentPath;
      });

    // Loads the cart whenever a session becomes active and clears it on logout.
    effect(() => {
      const authenticated = this.auth.isAuthenticated();
      untracked(() => {
        if (authenticated) {
          this.cart.load();
        } else {
          this.cart.reset();
        }
      });
    });
  }
}
