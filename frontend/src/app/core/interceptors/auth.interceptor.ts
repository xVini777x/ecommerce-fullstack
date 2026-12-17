import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../stores/auth.store';

/**
 * Marks a request that has already been retried after a token refresh, to
 * prevent infinite retry loops when the refreshed token is still rejected.
 */
export const AUTH_RETRY = new HttpContextToken<boolean>(() => false);

function redirectToLogin(): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (window.location.pathname !== '/entrar') {
    window.location.assign('/entrar?expired=1');
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const isApiRequest = req.url.startsWith(environment.apiUrl);
  const isAuthRequest = req.url.startsWith(`${environment.apiUrl}/auth/`);

  // Auth endpoints handle their own credentials cookie and must never be
  // retried through the refresh flow.
  if (!isApiRequest || isAuthRequest) {
    return next(req);
  }

  const store = inject(AuthStore);

  const withAuth = (request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> =>
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(withAuth(req, store.token())).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !req.context.get(AUTH_RETRY)
      ) {
        return store.refreshAccessToken().pipe(
          switchMap((token) =>
            next(withAuth(req, token).clone({ context: req.context.set(AUTH_RETRY, true) })),
          ),
          catchError(() => {
            redirectToLogin();
            return throwError(() => error);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
