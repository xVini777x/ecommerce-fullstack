import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../stores/auth.store';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor CSRF protection', () => {
  let http: HttpClient;
  let testing: HttpTestingController;
  let token: ReturnType<typeof signal<string | null>>;
  let refreshAccessToken: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    token = signal<string | null>(null);
    refreshAccessToken = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthStore,
          useValue: { token, refreshAccessToken },
        },
      ],
    });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    testing.verify();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    window.history.replaceState({}, '', '/');
  });

  it('sends X-XSRF-TOKEN and credentials on mutating auth requests', () => {
    document.cookie = 'XSRF-TOKEN=csrf-token-123; path=/';

    http.post(`${environment.apiUrl}/auth/login`, {}).subscribe();

    const request = testing.expectOne(`${environment.apiUrl}/auth/login`);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token-123');
    expect(request.request.withCredentials).toBe(true);
    request.flush({});
  });

  it('does not add the CSRF header to GET requests', () => {
    document.cookie = 'XSRF-TOKEN=csrf-token-123; path=/';

    http.get(`${environment.apiUrl}/auth/csrf`).subscribe();

    const request = testing.expectOne(`${environment.apiUrl}/auth/csrf`);
    expect(request.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    request.flush({});
  });

  it('omits the CSRF header when the cookie is missing', () => {
    http.post(`${environment.apiUrl}/auth/logout`, null).subscribe();

    const request = testing.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(request.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    request.flush(null);
  });

  it('adds CSRF protection to all mutating HTTP verbs', () => {
    document.cookie = 'XSRF-TOKEN=csrf-put; path=/';
    http.put(`${environment.apiUrl}/cart/items/1`, { quantity: 2 }).subscribe();
    const put = testing.expectOne(`${environment.apiUrl}/cart/items/1`);
    expect(put.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-put');
    expect(put.request.withCredentials).toBe(true);
    put.flush({});

    document.cookie = 'XSRF-TOKEN=csrf-patch; path=/';
    http.patch(`${environment.apiUrl}/orders/1/status`, { status: 'PAID' }).subscribe();
    const patch = testing.expectOne(`${environment.apiUrl}/orders/1/status`);
    expect(patch.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-patch');
    patch.flush({});

    document.cookie = 'XSRF-TOKEN=csrf-delete; path=/';
    http.delete(`${environment.apiUrl}/cart`).subscribe();
    const remove = testing.expectOne(`${environment.apiUrl}/cart`);
    expect(remove.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-delete');
    remove.flush(null);
  });

  it('ignores requests outside the API base url', () => {
    token.set('jwt-token');
    document.cookie = 'XSRF-TOKEN=csrf-token-123; path=/';

    http.post('https://example.com/webhook', {}).subscribe();

    const request = testing.expectOne('https://example.com/webhook');
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    expect(request.request.withCredentials).toBe(false);
    request.flush({});
  });

  it('attaches the bearer token to authenticated API calls', () => {
    token.set('jwt-token');

    http.get(`${environment.apiUrl}/cart`).subscribe();

    const request = testing.expectOne(`${environment.apiUrl}/cart`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    request.flush({});
  });

  it('attaches the bearer token to authenticated MFA management endpoints only', () => {
    token.set('jwt-token');
    document.cookie = 'XSRF-TOKEN=csrf-mfa; path=/';

    http.post(`${environment.apiUrl}/auth/mfa/enroll`, null).subscribe();
    const enroll = testing.expectOne(`${environment.apiUrl}/auth/mfa/enroll`);
    expect(enroll.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(enroll.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-mfa');
    enroll.flush({});

    http
      .post(`${environment.apiUrl}/auth/mfa/verify`, { mfaToken: 't', code: '123456' })
      .subscribe();
    const verify = testing.expectOne(`${environment.apiUrl}/auth/mfa/verify`);
    expect(verify.request.headers.has('Authorization')).toBe(false);
    expect(verify.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-mfa');
    expect(verify.request.withCredentials).toBe(true);
    verify.flush({});
  });

  it('never attaches a bearer token to auth endpoints', () => {
    token.set('jwt-token');

    http.post(`${environment.apiUrl}/auth/refresh`, null).subscribe();

    const request = testing.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('refreshes the token and retries the original request once on 401', () => {
    token.set('expired-token');
    refreshAccessToken.mockReturnValue(of('fresh-token'));

    http.get(`${environment.apiUrl}/orders`).subscribe((response) => {
      expect(response).toEqual({ content: [] });
    });

    const first = testing.expectOne(`${environment.apiUrl}/orders`);
    expect(first.request.headers.get('Authorization')).toBe('Bearer expired-token');
    first.flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);

    const retried = testing.expectOne(`${environment.apiUrl}/orders`);
    expect(retried.request.headers.get('Authorization')).toBe('Bearer fresh-token');
    retried.flush({ content: [] });
  });

  it('does not loop when the retried request also fails with 401', () => {
    token.set('expired-token');
    refreshAccessToken.mockReturnValue(of('fresh-token'));
    let captured: unknown;

    http.get(`${environment.apiUrl}/orders`).subscribe({
      error: (error: unknown) => {
        captured = error;
      },
    });

    testing
      .expectOne(`${environment.apiUrl}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    testing
      .expectOne(`${environment.apiUrl}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(captured).toBeInstanceOf(HttpErrorResponse);
    expect((captured as HttpErrorResponse).status).toBe(401);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('propagates the error when the refresh fails', () => {
    window.history.replaceState({}, '', '/entrar');
    token.set('expired-token');
    refreshAccessToken.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    let captured: unknown;

    http.get(`${environment.apiUrl}/orders`).subscribe({
      error: (error: unknown) => {
        captured = error;
      },
    });

    testing
      .expectOne(`${environment.apiUrl}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(captured).toBeInstanceOf(HttpErrorResponse);
    expect((captured as HttpErrorResponse).status).toBe(401);
    testing.expectNone(`${environment.apiUrl}/orders`);
  });

  it('propagates non-401 errors without trying to refresh', () => {
    token.set('jwt-token');
    let captured: unknown;

    http.get(`${environment.apiUrl}/orders`).subscribe({
      error: (error: unknown) => {
        captured = error;
      },
    });

    testing
      .expectOne(`${environment.apiUrl}/orders`)
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect((captured as HttpErrorResponse).status).toBe(500);
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});
