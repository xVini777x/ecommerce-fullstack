import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { AuthStore } from '../../core/stores/auth.store';
import { RegisterPage } from './register';

interface RegisterComponent {
  form: {
    setValue: (value: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
    }) => void;
    getRawValue: () => {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
    };
    invalid: boolean;
    touched: boolean;
  };
  redirect: ReturnType<typeof signal<string | null>>;
  submit: () => void;
}

function setup(queryParams: Record<string, string> = {}) {
  const auth = {
    register: vi.fn(),
    clearError: vi.fn(),
    loading: signal(false),
    error: signal<string | null>(null),
  };
  TestBed.configureTestingModule({
    imports: [RegisterPage],
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: auth },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(RegisterPage);
  fixture.detectChanges();
  return {
    auth,
    component: fixture.componentInstance as unknown as RegisterComponent,
  };
}

const validForm = {
  name: '  Bruno Lima ',
  email: 'Bruno@Example.com',
  password: 'secret123',
  confirmPassword: 'secret123',
};

describe('RegisterPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('sanitizes redirect targets', () => {
    expect(setup({ redirect: '/carrinho' }).component.redirect()).toBe('/carrinho');

    TestBed.resetTestingModule();
    expect(setup({ redirect: '//evil.example' }).component.redirect()).toBeNull();

    TestBed.resetTestingModule();
    expect(setup({ redirect: 'https://evil.example' }).component.redirect()).toBeNull();
  });

  it('rejects mismatched passwords and weak password patterns', () => {
    const { component, auth } = setup();

    component.form.setValue({ ...validForm, confirmPassword: 'different123' });
    component.submit();
    expect(auth.clearError).toHaveBeenCalled();
    expect(auth.register).not.toHaveBeenCalled();

    component.form.setValue({ ...validForm, password: 'onlyletters' });
    component.submit();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('registers normalized data and redirects after success', () => {
    const { component, auth } = setup({ redirect: '/checkout' });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.register.mockImplementation(
      (_payload: unknown, onSuccess?: () => void) => onSuccess?.(),
    );

    component.form.setValue(validForm);
    component.submit();

    expect(auth.register).toHaveBeenCalledWith(
      {
        name: 'Bruno Lima',
        email: 'bruno@example.com',
        password: 'secret123',
      },
      expect.any(Function),
    );
    expect(navigate).toHaveBeenCalledWith('/checkout');
  });

  it('redirects to home by default', () => {
    const { component, auth } = setup();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.register.mockImplementation(
      (_payload: unknown, onSuccess?: () => void) => onSuccess?.(),
    );

    component.form.setValue(validForm);
    component.submit();

    expect(navigate).toHaveBeenCalledWith('/');
  });
});
