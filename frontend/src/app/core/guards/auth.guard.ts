import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { NotificationService } from '../services/notification.service';
import { AuthStore } from '../stores/auth.store';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/entrar'], {
    queryParams: { redirect: state.url },
  });
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const notify = inject(NotificationService);

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/entrar'], {
      queryParams: { redirect: state.url },
    });
  }

  if (!auth.isAdmin()) {
    notify.error('Acesso restrito a administradores.');
    return router.createUrlTree(['/']);
  }

  return true;
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  return auth.isAuthenticated() ? router.createUrlTree(['/']) : true;
};
