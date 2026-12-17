import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthStore } from '../../core/stores/auth.store';
import { CartStore } from '../../core/stores/cart.store';
import { Header } from './header';

interface HeaderComponent {
  mobileOpen: ReturnType<typeof signal<boolean>>;
  userMenuOpen: ReturnType<typeof signal<boolean>>;
  cartBadge: () => string;
  onSearchSubmit: (event: Event, input: HTMLInputElement) => void;
  toggleMobile: () => void;
  toggleUserMenu: () => void;
  closeMenus: () => void;
  logout: () => void;
}

function setup(options: { authenticated?: boolean; admin?: boolean; totalItems?: number } = {}) {
  const authenticated = signal(options.authenticated ?? false);
  const isAdmin = signal(options.admin ?? false);
  const totalItems = signal(options.totalItems ?? 0);
  const auth = {
    isAuthenticated: authenticated,
    isAdmin,
    initials: signal('AS'),
    firstName: signal('Ana'),
    user: signal({ name: 'Ana Souza', email: 'ana@example.com', role: 'CUSTOMER' }),
    logout: vi.fn(() => authenticated.set(false)),
  };
  const cart = {
    totalItems,
    load: vi.fn(),
    reset: vi.fn(),
  };
  TestBed.configureTestingModule({
    imports: [Header],
    providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: auth },
      { provide: CartStore, useValue: cart },
    ],
  });
  const fixture = TestBed.createComponent(Header);
  fixture.detectChanges();
  return {
    fixture,
    auth,
    cart,
    component: fixture.componentInstance as unknown as HeaderComponent,
  };
}

describe('Header', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('caps the cart badge at 99+', () => {
    const { component, cart } = setup({ totalItems: 120 });
    expect(component.cartBadge()).toBe('99+');
    cart.totalItems.set(7);
    expect(component.cartBadge()).toBe('7');
  });

  it('renders guest navigation with login links', () => {
    const { fixture } = setup();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Entrar');
    expect(text).not.toContain('Admin');
  });

  it('shows admin links and user summary for admin sessions', () => {
    const { fixture } = setup({ authenticated: true, admin: true });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Admin');
    expect(text).toContain('Ana');
  });

  it('submits header search with trimmed terms and closes menus', () => {
    const { component } = setup();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.mobileOpen.set(true);
    component.userMenuOpen.set(true);
    const input = { value: '  notebook  ' } as HTMLInputElement;
    const event = { preventDefault: vi.fn() } as unknown as Event;

    component.onSearchSubmit(event, input);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(input.value).toBe('');
    expect(component.mobileOpen()).toBe(false);
    expect(component.userMenuOpen()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/produtos'], {
      queryParams: { name: 'notebook' },
    });

    component.onSearchSubmit(event, { value: '   ' } as HTMLInputElement);
    expect(navigate).toHaveBeenLastCalledWith(['/produtos'], { queryParams: {} });
  });

  it('toggles mobile and user menus exclusively', () => {
    const { component } = setup();

    component.toggleUserMenu();
    expect(component.userMenuOpen()).toBe(true);
    expect(component.mobileOpen()).toBe(false);

    component.toggleMobile();
    expect(component.mobileOpen()).toBe(true);
    expect(component.userMenuOpen()).toBe(false);

    component.closeMenus();
    expect(component.mobileOpen()).toBe(false);
    expect(component.userMenuOpen()).toBe(false);
  });

  it('logs out and navigates home', () => {
    const { component, auth } = setup({ authenticated: true });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.logout();

    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/']);
  });
});
