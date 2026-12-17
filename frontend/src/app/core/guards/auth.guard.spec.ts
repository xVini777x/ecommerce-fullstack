import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { NotificationService } from '../services/notification.service';
import { AuthStore } from '../stores/auth.store';
import { adminGuard, authGuard, guestGuard } from './auth.guard';

describe('auth guards', () => {
  let isAuthenticated: ReturnType<typeof signal<boolean>>;
  let isAdmin: ReturnType<typeof signal<boolean>>;
  let router: { createUrlTree: ReturnType<typeof vi.fn> };
  let notify: { error: ReturnType<typeof vi.fn> };
  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/carrinho' } as RouterStateSnapshot;

  beforeEach(() => {
    isAuthenticated = signal(false);
    isAdmin = signal(false);
    router = {
      createUrlTree: vi.fn((commands: unknown[], extras: unknown) => ({ commands, extras })),
    };
    notify = { error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthStore,
          useValue: { isAuthenticated, isAdmin },
        },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: notify },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('allows authenticated users through authGuard', () => {
    isAuthenticated.set(true);
    const result = TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(result).toBe(true);
  });

  it('redirects anonymous users to login preserving the target url', () => {
    const result = TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(router.createUrlTree).toHaveBeenCalledWith(['/entrar'], {
      queryParams: { redirect: '/carrinho' },
    });
    expect(result).toEqual({
      commands: ['/entrar'],
      extras: { queryParams: { redirect: '/carrinho' } },
    });
  });

  it('redirects anonymous users from adminGuard to login', () => {
    const result = TestBed.runInInjectionContext(() => adminGuard(route, state));
    expect(result).toEqual({
      commands: ['/entrar'],
      extras: { queryParams: { redirect: '/carrinho' } },
    });
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('blocks non-admin customers from the admin area', () => {
    isAuthenticated.set(true);
    const result = TestBed.runInInjectionContext(() => adminGuard(route, state));
    expect(notify.error).toHaveBeenCalledWith('Acesso restrito a administradores.');
    expect(router.createUrlTree).toHaveBeenCalledWith(['/']);
    expect(result).toEqual({ commands: ['/'], extras: undefined });
  });

  it('allows admins through adminGuard', () => {
    isAuthenticated.set(true);
    isAdmin.set(true);
    const result = TestBed.runInInjectionContext(() => adminGuard(route, state));
    expect(result).toBe(true);
  });

  it('keeps authenticated users away from guest routes', () => {
    isAuthenticated.set(true);
    const authed = TestBed.runInInjectionContext(() => guestGuard(route, state));
    expect(authed).toEqual({ commands: ['/'], extras: undefined });

    isAuthenticated.set(false);
    const guest = TestBed.runInInjectionContext(() => guestGuard(route, state));
    expect(guest).toBe(true);
  });
});
