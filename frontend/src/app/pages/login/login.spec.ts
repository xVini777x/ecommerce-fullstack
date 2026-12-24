import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { AuthStore } from '../../core/stores/auth.store';
import { LoginPage } from './login';

interface LoginComponent {
  form: {
    setValue: (value: { email: string; password: string }) => void;
    getRawValue: () => { email: string; password: string };
    invalid: boolean;
    touched: boolean;
  };
  mfaForm: {
    setValue: (value: { code: string }) => void;
    getRawValue: () => { code: string };
    reset: () => void;
    invalid: boolean;
    touched: boolean;
  };
  showPassword: ReturnType<typeof signal<boolean>>;
  expired: ReturnType<typeof signal<boolean>>;
  redirect: ReturnType<typeof signal<string | null>>;
  submit: () => void;
  submitMfa: () => void;
  cancelMfa: () => void;
  fillDemo: (role: 'customer' | 'admin') => void;
}

function setup(queryParams: Record<string, string> = {}, options: { mfaPending?: boolean } = {}) {
  const auth = {
    login: vi.fn(),
    verifyMfa: vi.fn(),
    cancelMfa: vi.fn(),
    clearError: vi.fn(),
    loading: signal(false),
    error: signal<string | null>(null),
    mfaPending: signal(options.mfaPending ?? false),
  };
  TestBed.configureTestingModule({
    imports: [LoginPage],
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: auth },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(LoginPage);
  fixture.detectChanges();
  return {
    fixture,
    auth,
    component: fixture.componentInstance as unknown as LoginComponent,
  };
}

describe('LoginPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('reads expiry and accepts only internal redirect targets', () => {
    const { component } = setup({ expired: '1', redirect: '/carrinho' });
    expect(component.expired()).toBe(true);
    expect(component.redirect()).toBe('/carrinho');

    TestBed.resetTestingModule();
    const unsafe = setup({ redirect: '//evil.example' });
    expect(unsafe.component.expired()).toBe(false);
    expect(unsafe.component.redirect()).toBeNull();

    TestBed.resetTestingModule();
    const relative = setup({ redirect: 'carrinho' });
    expect(relative.component.redirect()).toBeNull();
  });

  it('validates required fields before calling the backend', () => {
    const { component, auth } = setup();

    component.submit();

    expect(auth.clearError).toHaveBeenCalled();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('submits trimmed credentials and redirects after success', () => {
    const { component, auth } = setup({ redirect: '/carrinho' });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.login.mockImplementation((_payload: unknown, onSuccess?: () => void) => onSuccess?.());

    component.form.setValue({ email: 'ana@example.com', password: 'secret123' });
    component.submit();

    expect(auth.login).toHaveBeenCalledWith(
      { email: 'ana@example.com', password: 'secret123' },
      expect.any(Function),
    );
    expect(navigate).toHaveBeenCalledWith('/carrinho');
  });

  it('falls back to the home page when there is no redirect', () => {
    const { component, auth } = setup();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.login.mockImplementation((_payload: unknown, onSuccess?: () => void) => onSuccess?.());

    component.form.setValue({ email: 'ana@example.com', password: 'secret123' });
    component.submit();

    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('renders and validates the MFA challenge form', () => {
    const { fixture, component, auth } = setup({ redirect: '/pedidos' }, { mfaPending: true });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    expect(fixture.nativeElement.textContent).toContain('Verificação em duas etapas');

    component.submitMfa();
    expect(auth.verifyMfa).not.toHaveBeenCalled();

    auth.verifyMfa.mockImplementation((_code: string, onSuccess?: () => void) => onSuccess?.());
    component.mfaForm.setValue({ code: '123456' });
    component.submitMfa();

    expect(auth.verifyMfa).toHaveBeenCalledWith('123456', expect.any(Function));
    expect(navigate).toHaveBeenCalledWith('/pedidos');
  });

  it('cancels the MFA challenge and resets the code field', () => {
    const { component, auth } = setup({}, { mfaPending: true });
    component.mfaForm.setValue({ code: '123456' });

    component.cancelMfa();

    expect(auth.cancelMfa).toHaveBeenCalledTimes(1);
    expect(component.mfaForm.getRawValue().code).toBe('');
  });

  it('fills demo credentials for customer and admin roles', () => {
    const { component, auth } = setup();
    component.showPassword.set(true);

    component.fillDemo('customer');
    expect(component.form.getRawValue()).toEqual({
      email: 'customer@ecommerce.com',
      password: 'Customer@123',
    });
    expect(component.showPassword()).toBe(false);
    expect(auth.clearError).toHaveBeenCalledTimes(1);

    component.fillDemo('admin');
    expect(component.form.getRawValue()).toEqual({
      email: 'admin@ecommerce.com',
      password: 'Admin@123',
    });
  });
});
