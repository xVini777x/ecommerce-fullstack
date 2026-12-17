import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor CSRF protection', () => {
  let http: HttpClient;
  let testing: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    testing.verify();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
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
});
