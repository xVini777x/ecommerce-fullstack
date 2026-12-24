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

const CSRF_COOKIE_NAME = 'XSRF-TOKEN';
const CSRF_HEADER_NAME = 'X-XSRF-TOKEN';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  for (const entry of document.cookie.split(';')) {
    const separator = entry.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const cookieName = entry.slice(0, separator).trim();
    if (cookieName === name) {
      return decodeURIComponent(entry.slice(separator + 1).trim());
    }
  }
  return null;
}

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
  if (!isApiRequest) {
    return next(req);
  }

  // Double-submit CSRF protection for every state-changing API call,
  // including the unauthenticated /auth/** endpoints.
  const isMutating = MUTATING_METHODS.has(req.method.toUpperCase());
  const xsrfToken = isMutating ? readCookie(CSRF_COOKIE_NAME) : null;
  const request = xsrfToken
    ? req.clone({
        setHeaders: { [CSRF_HEADER_NAME]: xsrfToken },
        // Ensure the XSRF-TOKEN cookie is sent on cross-origin dev calls.
        withCredentials: true,
      })
    : req;

  // Auth endpoints handle their own credentials cookie and must never be
  // retried through the refresh flow. The admin MFA management endpoints
  // (/auth/mfa/enroll, /confirm, /status, /disable) are authenticated and need
  // the bearer token, while /auth/mfa/verify is part of the login challenge.
  const authBaseUrl = `${environment.apiUrl}/auth/`;
  const isMfaAdminRequest =
    request.url.startsWith(`${authBaseUrl}mfa/`) && !request.url.endsWith('/mfa/verify');
  const isAuthRequest = request.url.startsWith(authBaseUrl) && !isMfaAdminRequest;
  if (isAuthRequest) {
    return next(request);
  }

  const store = inject(AuthStore);

  const withAuth = (candidate: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> =>
    token ? candidate.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : candidate;

  return next(withAuth(request, store.token())).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !req.context.get(AUTH_RETRY)
      ) {
        return store.refreshAccessToken().pipe(
          switchMap((token) =>
            next(withAuth(request, token).clone({ context: req.context.set(AUTH_RETRY, true) })),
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
