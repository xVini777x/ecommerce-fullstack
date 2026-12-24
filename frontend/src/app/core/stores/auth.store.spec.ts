import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { AuthResponse } from '../models/auth.models';
import { AuthApiService } from '../services/auth-api.service';
import { NotificationService } from '../services/notification.service';
import { AuthStore } from './auth.store';

const authResponse: AuthResponse = {
  token: 'jwt-token',
  tokenType: 'Bearer',
  email: 'ana@example.com',
  name: 'Ana Souza',
  role: 'CUSTOMER',
};

describe('AuthStore', () => {
  let store: InstanceType<typeof AuthStore>;
  let api: {
    csrf: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    verifyMfa: ReturnType<typeof vi.fn>;
  };
  let notify: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    api = {
      csrf: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      verifyMfa: vi.fn(),
    };
    notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthApiService, useValue: api },
        { provide: NotificationService, useValue: notify },
      ],
    });
    store = TestBed.inject(AuthStore);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('starts unauthenticated with visitor display defaults', () => {
    expect(store.isAuthenticated()).toBe(false);
    expect(store.isAdmin()).toBe(false);
    expect(store.displayName()).toBe('Visitante');
    expect(store.firstName()).toBe('Visitante');
    expect(store.initials()).toBe('A');
  });

  it('logs in, stores only the profile and notifies success', () => {
    api.login.mockReturnValue(of(authResponse));
    const onSuccess = vi.fn();

    store.login({ email: 'ana@example.com', password: 'secret123' }, onSuccess);

    expect(api.login).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secret123',
    });
    expect(store.isAuthenticated()).toBe(true);
    expect(store.isAdmin()).toBe(false);
    expect(store.token()).toBe('jwt-token');
    expect(store.displayName()).toBe('Ana Souza');
    expect(store.firstName()).toBe('Ana');
    expect(store.initials()).toBe('AS');
    expect(JSON.parse(localStorage.getItem('vnm.user') ?? '{}')).toEqual({
      name: 'Ana Souza',
      email: 'ana@example.com',
      role: 'CUSTOMER',
    });
    expect(notify.success).toHaveBeenCalledWith('Bem-vindo(a) de volta, Ana!');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('exposes admin role and handles login errors', () => {
    api.login.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            error: { message: 'Invalid email or password' },
          }),
      ),
    );

    store.login({ email: 'ana@example.com', password: 'wrong' });

    expect(store.isAuthenticated()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('Credenciais inválidas ou sessão expirada.');
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível entrar: Credenciais inválidas ou sessão expirada.',
    );

    api.login.mockReturnValue(of({ ...authResponse, role: 'ADMIN', name: 'Admin' }));
    store.login({ email: 'admin@example.com', password: 'Admin@123' });
    expect(store.isAdmin()).toBe(true);
  });

  it('registers a new account and surfaces backend validation errors', () => {
    api.register.mockReturnValue(of({ ...authResponse, name: 'Bruno Lima' }));
    const onSuccess = vi.fn();

    store.register(
      { name: 'Bruno Lima', email: 'bruno@example.com', password: 'secret123' },
      onSuccess,
    );

    expect(api.register).toHaveBeenCalledWith({
      name: 'Bruno Lima',
      email: 'bruno@example.com',
      password: 'secret123',
    });
    expect(store.user()?.name).toBe('Bruno Lima');
    expect(notify.success).toHaveBeenCalledWith('Conta criada com sucesso. Bem-vindo(a), Bruno!');
    expect(onSuccess).toHaveBeenCalledTimes(1);

    api.register.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Email already registered' },
          }),
      ),
    );
    store.register({
      name: 'Bruno Lima',
      email: 'bruno@example.com',
      password: 'secret123',
    });
    expect(store.error()).toBe('Este e-mail já está cadastrado. Tente entrar com sua conta.');
  });

  it('bootstraps CSRF before refreshing the access token on restore', async () => {
    const order: string[] = [];
    api.csrf.mockImplementation(() => {
      order.push('csrf');
      return of({ token: 'csrf', headerName: 'X-XSRF-TOKEN' });
    });
    api.refresh.mockImplementation(() => {
      order.push('refresh');
      return of(authResponse);
    });

    await store.restore();

    expect(order).toEqual(['csrf', 'refresh']);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.token()).toBe('jwt-token');
  });

  it('clears the local session when restore fails', async () => {
    api.csrf.mockReturnValue(of({ token: 'csrf', headerName: 'X-XSRF-TOKEN' }));
    api.refresh.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));

    await store.restore();

    expect(store.isAuthenticated()).toBe(false);
    expect(store.token()).toBeNull();
    expect(localStorage.getItem('vnm.user')).toBeNull();
  });

  it('shares a single refresh request between concurrent callers', async () => {
    const refresh$ = new Subject<AuthResponse>();
    api.refresh.mockReturnValue(refresh$.asObservable());

    const first = firstValueFrom(store.refreshAccessToken());
    const second = firstValueFrom(store.refreshAccessToken());

    expect(api.refresh).toHaveBeenCalledTimes(1);

    refresh$.next(authResponse);
    refresh$.complete();

    await expect(first).resolves.toBe('jwt-token');
    await expect(second).resolves.toBe('jwt-token');
    expect(store.token()).toBe('jwt-token');

    api.refresh.mockReturnValue(of(authResponse));
    await expect(firstValueFrom(store.refreshAccessToken())).resolves.toBe('jwt-token');
    expect(api.refresh).toHaveBeenCalledTimes(2);
  });

  it('clears the session when refresh is rejected with 401', async () => {
    api.login.mockReturnValue(of(authResponse));
    store.login({ email: 'ana@example.com', password: 'secret123' });

    api.refresh.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));

    await expect(firstValueFrom(store.refreshAccessToken())).rejects.toBeTruthy();
    expect(store.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('vnm.user')).toBeNull();
  });

  it('handles the MFA login challenge and verifies the TOTP code', () => {
    api.login.mockReturnValue(of({ mfaRequired: true, mfaToken: 'challenge-token' }));
    const onLoginSuccess = vi.fn();

    store.login({ email: 'admin@example.com', password: 'Admin@123' }, onLoginSuccess);

    expect(store.mfaPending()).toBe(true);
    expect(store.mfaToken()).toBe('challenge-token');
    expect(store.isAuthenticated()).toBe(false);
    expect(store.loading()).toBe(false);
    expect(onLoginSuccess).not.toHaveBeenCalled();
    expect(notify.info).toHaveBeenCalled();

    api.verifyMfa.mockReturnValue(of({ ...authResponse, role: 'ADMIN', name: 'Admin' }));
    const onVerifySuccess = vi.fn();
    store.verifyMfa('123456', onVerifySuccess);

    expect(api.verifyMfa).toHaveBeenCalledWith({
      mfaToken: 'challenge-token',
      code: '123456',
    });
    expect(store.mfaPending()).toBe(false);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.isAdmin()).toBe(true);
    expect(notify.success).toHaveBeenCalledWith('Bem-vindo(a) de volta, Admin!');
    expect(onVerifySuccess).toHaveBeenCalledTimes(1);
  });

  it('keeps the MFA challenge on verification errors and allows cancelling', () => {
    api.login.mockReturnValue(of({ mfaRequired: true, mfaToken: 'challenge-token' }));
    store.login({ email: 'admin@example.com', password: 'Admin@123' });

    api.verifyMfa.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            error: { message: 'Invalid TOTP code' },
          }),
      ),
    );
    store.verifyMfa('000000');

    expect(store.mfaPending()).toBe(true);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('Credenciais inválidas ou sessão expirada.');
    expect(notify.error).toHaveBeenCalledWith(
      'Não foi possível verificar o código: Credenciais inválidas ou sessão expirada.',
    );

    store.cancelMfa();
    expect(store.mfaPending()).toBe(false);
    expect(store.error()).toBeNull();

    store.verifyMfa('123456');
    expect(api.verifyMfa).toHaveBeenCalledTimes(1);
  });

  it('logs out locally and revokes the refresh token on the server', () => {
    api.login.mockReturnValue(of(authResponse));
    store.login({ email: 'ana@example.com', password: 'secret123' });
    api.logout.mockReturnValue(of(undefined));

    store.logout();

    expect(api.logout).toHaveBeenCalledTimes(1);
    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(localStorage.getItem('vnm.user')).toBeNull();
    expect(notify.info).toHaveBeenCalledWith('Você saiu da sua conta.');
  });

  it('ignores logout server errors and clears local errors on demand', () => {
    api.login.mockReturnValue(of(authResponse));
    store.login({ email: 'ana@example.com', password: 'secret123' });
    api.logout.mockReturnValue(throwError(() => new Error('offline')));

    expect(() => store.logout()).not.toThrow();

    api.login.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Email already registered' },
          }),
      ),
    );
    store.login({ email: 'ana@example.com', password: 'secret123' });
    expect(store.error()).not.toBeNull();
    store.clearError();
    expect(store.error()).toBeNull();
  });
});
