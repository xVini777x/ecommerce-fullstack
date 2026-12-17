import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import {
  Observable,
  catchError,
  finalize,
  firstValueFrom,
  map,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';
import {
  AuthResponse,
  AuthUser,
  LoginRequest,
  RegisterRequest,
} from '../models/auth.models';
import { AuthApiService } from '../services/auth-api.service';
import { NotificationService } from '../services/notification.service';
import { getFirstName, getInitials } from '../utils/format';
import { getErrorMessage } from '../utils/http-error';
import { clearStoredUser, readStoredUser, writeStoredUser } from '../utils/session';

interface AuthState {
  /** Short-lived JWT kept in memory only (never persisted to Web Storage). */
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  token: null,
  user: readStoredUser(),
  loading: false,
  error: null,
};

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    isAuthenticated: computed(() => store.token() !== null && store.user() !== null),
    isAdmin: computed(() => store.user()?.role === 'ADMIN'),
    displayName: computed(() => store.user()?.name ?? 'Visitante'),
    firstName: computed(() => getFirstName(store.user()?.name) || 'Visitante'),
    initials: computed(() => getInitials(store.user()?.name)),
  })),
  withMethods(
    (
      store,
      api = inject(AuthApiService),
      notify = inject(NotificationService),
    ) => {
      let refreshInFlight: Observable<string> | null = null;

      const clearLocalSession = (): void => {
        clearStoredUser();
        patchState(store, { token: null, user: null, loading: false });
      };

      const applySession = (response: AuthResponse): void => {
        const user: AuthUser = {
          name: response.name,
          email: response.email,
          role: response.role,
        };
        writeStoredUser(user);
        patchState(store, {
          token: response.token,
          user,
          loading: false,
          error: null,
        });
      };

      const handleFailure = (prefix: string) => {
        return (error: unknown): void => {
          const message = getErrorMessage(error);
          patchState(store, { loading: false, error: message });
          notify.error(`${prefix}: ${message}`);
        };
      };

      /**
       * Exchanges the HttpOnly refresh cookie for a new access token.
       * Concurrent callers share the same in-flight request (single-flight)
       * so refresh token rotation is never triggered in parallel.
       */
      const refreshAccessToken = (): Observable<string> => {
        if (!refreshInFlight) {
          refreshInFlight = api.refresh().pipe(
            tap((response) => applySession(response)),
            map((response) => response.token),
            catchError((error: unknown) => {
              if (
                error instanceof HttpErrorResponse &&
                (error.status === 401 || error.status === 403)
              ) {
                clearLocalSession();
              }
              return throwError(() => error);
            }),
            finalize(() => {
              refreshInFlight = null;
            }),
            shareReplay({ bufferSize: 1, refCount: false }),
          );
        }
        return refreshInFlight;
      };

      return {
        refreshAccessToken,

        /**
         * Called once on application startup (APP_INITIALIZER) to silently
         * restore the session from the HttpOnly refresh cookie.
         */
        async restore(): Promise<void> {
          try {
            // Bootstrap the XSRF-TOKEN cookie before the refresh POST.
            await firstValueFrom(api.csrf());
            await firstValueFrom(refreshAccessToken());
          } catch {
            clearLocalSession();
          }
        },

        login(credentials: LoginRequest, onSuccess?: () => void): void {
          patchState(store, { loading: true, error: null });
          api.login(credentials).subscribe({
            next: (response) => {
              applySession(response);
              notify.success(`Bem-vindo(a) de volta, ${getFirstName(response.name)}!`);
              onSuccess?.();
            },
            error: handleFailure('Não foi possível entrar'),
          });
        },

        register(payload: RegisterRequest, onSuccess?: () => void): void {
          patchState(store, { loading: true, error: null });
          api.register(payload).subscribe({
            next: (response) => {
              applySession(response);
              notify.success(`Conta criada com sucesso. Bem-vindo(a), ${getFirstName(response.name)}!`);
              onSuccess?.();
            },
            error: handleFailure('Não foi possível criar sua conta'),
          });
        },

        logout(): void {
          clearLocalSession();
          patchState(store, { error: null });
          // Best-effort server-side revocation; local state is cleared immediately.
          api.logout().subscribe({ error: () => undefined });
          notify.info('Você saiu da sua conta.');
        },

        clearError(): void {
          patchState(store, { error: null });
        },
      };
    },
  ),
);
