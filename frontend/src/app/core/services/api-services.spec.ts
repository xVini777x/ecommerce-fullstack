import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import { AuthApiService } from './auth-api.service';
import { CartApiService } from './cart-api.service';
import { CatalogApiService } from './catalog-api.service';
import { NotificationService } from './notification.service';
import { OrderApiService } from './order-api.service';

describe('API services', () => {
  let http: HttpTestingController;
  let authApi: AuthApiService;
  let catalogApi: CatalogApiService;
  let cartApi: CartApiService;
  let orderApi: OrderApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    authApi = TestBed.inject(AuthApiService);
    catalogApi = TestBed.inject(CatalogApiService);
    cartApi = TestBed.inject(CartApiService);
    orderApi = TestBed.inject(OrderApiService);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('calls auth endpoints with credentials for cookies', () => {
    authApi.csrf().subscribe();
    const csrf = http.expectOne(`${environment.apiUrl}/auth/csrf`);
    expect(csrf.request.method).toBe('GET');
    expect(csrf.request.withCredentials).toBe(true);
    csrf.flush({ token: 'csrf', headerName: 'X-XSRF-TOKEN' });

    const login = { email: 'ana@example.com', password: 'secret123' };
    authApi.login(login).subscribe();
    const loginReq = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(loginReq.request.method).toBe('POST');
    expect(loginReq.request.body).toEqual(login);
    expect(loginReq.request.withCredentials).toBe(true);
    loginReq.flush({});

    const register = { name: 'Ana', email: 'ana@example.com', password: 'secret123' };
    authApi.register(register).subscribe();
    const registerReq = http.expectOne(`${environment.apiUrl}/auth/register`);
    expect(registerReq.request.method).toBe('POST');
    expect(registerReq.request.body).toEqual(register);
    expect(registerReq.request.withCredentials).toBe(true);
    registerReq.flush({});

    authApi.refresh().subscribe();
    const refreshReq = http.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(refreshReq.request.method).toBe('POST');
    expect(refreshReq.request.withCredentials).toBe(true);
    refreshReq.flush({});

    authApi.logout().subscribe();
    const logoutReq = http.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(logoutReq.request.method).toBe('POST');
    expect(logoutReq.request.withCredentials).toBe(true);
    logoutReq.flush(null);

    const mfaChallenge = { mfaToken: 'challenge', code: '123456' };
    authApi.verifyMfa(mfaChallenge).subscribe();
    const verifyReq = http.expectOne(`${environment.apiUrl}/auth/mfa/verify`);
    expect(verifyReq.request.method).toBe('POST');
    expect(verifyReq.request.body).toEqual(mfaChallenge);
    expect(verifyReq.request.withCredentials).toBe(true);
    verifyReq.flush({});

    authApi.enrollMfa().subscribe();
    const enrollReq = http.expectOne(`${environment.apiUrl}/auth/mfa/enroll`);
    expect(enrollReq.request.method).toBe('POST');
    expect(enrollReq.request.withCredentials).toBe(true);
    enrollReq.flush({ secret: 'ABC', otpauthUri: 'otpauth://totp/x' });

    authApi.confirmMfa({ code: '123456' }).subscribe();
    const confirmReq = http.expectOne(`${environment.apiUrl}/auth/mfa/confirm`);
    expect(confirmReq.request.method).toBe('POST');
    expect(confirmReq.request.body).toEqual({ code: '123456' });
    confirmReq.flush(null);

    authApi.disableMfa({ password: 'secret', code: '654321' }).subscribe();
    const disableReq = http.expectOne(`${environment.apiUrl}/auth/mfa/disable`);
    expect(disableReq.request.method).toBe('POST');
    expect(disableReq.request.body).toEqual({ password: 'secret', code: '654321' });
    disableReq.flush(null);

    authApi.getMfaStatus().subscribe();
    const statusReq = http.expectOne(`${environment.apiUrl}/auth/mfa/status`);
    expect(statusReq.request.method).toBe('GET');
    expect(statusReq.request.withCredentials).toBe(true);
    statusReq.flush({ enabled: false });
  });

  it('builds catalog query params and CRUD requests', () => {
    catalogApi.getCategories().subscribe();
    http.expectOne(`${environment.apiUrl}/categories`).flush([]);

    catalogApi.getCategory(3).subscribe();
    http.expectOne(`${environment.apiUrl}/categories/3`).flush({});

    catalogApi.getProducts().subscribe();
    const plain = http.expectOne(`${environment.apiUrl}/products`);
    expect(plain.request.params.keys()).toEqual([]);
    plain.flush({});

    catalogApi
      .getProducts({
        categoryId: 2,
        name: '  notebook  ',
        page: 1,
        size: 9,
        sort: 'price,asc',
      })
      .subscribe();
    const filtered = http.expectOne((req) => req.url === `${environment.apiUrl}/products`);
    expect(filtered.request.params.get('categoryId')).toBe('2');
    expect(filtered.request.params.get('name')).toBe('notebook');
    expect(filtered.request.params.get('page')).toBe('1');
    expect(filtered.request.params.get('size')).toBe('9');
    expect(filtered.request.params.get('sort')).toBe('price,asc');
    filtered.flush({});

    catalogApi.getProduct(7).subscribe();
    http.expectOne(`${environment.apiUrl}/products/7`).flush({});

    const payload = {
      name: 'Produto',
      description: 'Descrição',
      sku: 'SKU-1',
      price: 10,
      stockQuantity: 5,
      categoryId: 1,
    };
    catalogApi.createProduct(payload).subscribe();
    const create = http.expectOne(`${environment.apiUrl}/products`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({});

    catalogApi.updateProduct(7, payload).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/products/7`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({});

    catalogApi.deleteProduct(7).subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/products/7`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('calls cart endpoints with the expected verbs and bodies', () => {
    cartApi.getCart().subscribe();
    http.expectOne(`${environment.apiUrl}/cart`).flush({});

    cartApi.addItem({ productId: 1, quantity: 2 }).subscribe();
    const add = http.expectOne(`${environment.apiUrl}/cart/items`);
    expect(add.request.method).toBe('POST');
    expect(add.request.body).toEqual({ productId: 1, quantity: 2 });
    add.flush({});

    cartApi.updateItem(5, { quantity: 3 }).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/cart/items/5`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ quantity: 3 });
    update.flush({});

    cartApi.removeItem(5).subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/cart/items/5`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({});

    cartApi.clear().subscribe();
    const clear = http.expectOne(`${environment.apiUrl}/cart`);
    expect(clear.request.method).toBe('DELETE');
    clear.flush(null);
  });

  it('calls order endpoints including pagination and status updates', () => {
    orderApi.checkout().subscribe();
    const checkout = http.expectOne(`${environment.apiUrl}/orders`);
    expect(checkout.request.method).toBe('POST');
    checkout.flush({});

    orderApi.getOrders().subscribe();
    const list = http.expectOne(`${environment.apiUrl}/orders?page=0&size=5`);
    expect(list.request.method).toBe('GET');
    list.flush({});

    orderApi.getOrders(2, 10).subscribe();
    http.expectOne(`${environment.apiUrl}/orders?page=2&size=10`).flush({});

    orderApi.getOrder(9).subscribe();
    http.expectOne(`${environment.apiUrl}/orders/9`).flush({});

    orderApi.pay(9).subscribe();
    const pay = http.expectOne(`${environment.apiUrl}/orders/9/pay`);
    expect(pay.request.method).toBe('POST');
    pay.flush({});

    orderApi.updateStatus(9, 'SHIPPED').subscribe();
    const status = http.expectOne(`${environment.apiUrl}/orders/9/status`);
    expect(status.request.method).toBe('PATCH');
    expect(status.request.body).toEqual({ status: 'SHIPPED' });
    status.flush({});
  });
});

describe('NotificationService', () => {
  it('opens snackbars with kind-specific durations', () => {
    const snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      providers: [{ provide: MatSnackBar, useValue: snackBar }],
    });
    const service = TestBed.inject(NotificationService);

    service.success('ok');
    service.error('falha');
    service.info('info');

    expect(snackBar.open).toHaveBeenNthCalledWith(1, 'ok', undefined, {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      panelClass: ['vnm-snack', 'vnm-snack-success'],
    });
    expect(snackBar.open).toHaveBeenNthCalledWith(2, 'falha', undefined, {
      duration: 5500,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      panelClass: ['vnm-snack', 'vnm-snack-error'],
    });
    expect(snackBar.open).toHaveBeenNthCalledWith(3, 'info', undefined, {
      duration: 4000,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      panelClass: ['vnm-snack', 'vnm-snack-info'],
    });
    TestBed.resetTestingModule();
  });
});
