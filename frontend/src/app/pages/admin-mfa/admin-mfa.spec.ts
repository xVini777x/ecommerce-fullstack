import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthApiService } from '../../core/services/auth-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { AdminMfaPage } from './admin-mfa';

interface AdminMfaComponent {
  loading: () => boolean;
  busy: () => boolean;
  enabled: () => boolean;
  enrollment: () => { secret: string; otpauthUri: string } | null;
  confirmForm: {
    setValue: (value: { code: string }) => void;
    invalid: boolean;
    touched: boolean;
  };
  disableForm: {
    setValue: (value: { password: string; code: string }) => void;
    invalid: boolean;
    touched: boolean;
  };
  startEnroll: () => void;
  cancelEnroll: () => void;
  confirm: () => void;
  disable: () => void;
  ngOnInit: () => void;
}

function setup() {
  const api = {
    getMfaStatus: vi.fn(),
    enrollMfa: vi.fn(),
    confirmMfa: vi.fn(),
    disableMfa: vi.fn(),
  };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  TestBed.configureTestingModule({
    imports: [AdminMfaPage],
    providers: [
      provideRouter([]),
      { provide: AuthApiService, useValue: api },
      { provide: NotificationService, useValue: notify },
    ],
  });
  const fixture = TestBed.createComponent(AdminMfaPage);
  return {
    fixture,
    api,
    notify,
    component: fixture.componentInstance as unknown as AdminMfaComponent,
  };
}

describe('AdminMfaPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads a disabled status and starts enrollment', () => {
    const { fixture, api, component } = setup();
    api.getMfaStatus.mockReturnValue(of({ enabled: false }));
    api.enrollMfa.mockReturnValue(
      of({
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/VNM:admin?secret=JBSWY3DPEHPK3PXP',
      }),
    );

    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.enabled()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('MFA desativado');

    component.startEnroll();
    expect(api.enrollMfa).toHaveBeenCalledTimes(1);
    expect(component.busy()).toBe(false);
    expect(component.enrollment()?.secret).toBe('JBSWY3DPEHPK3PXP');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('JBSWY3DPEHPK3PXP');

    component.cancelEnroll();
    expect(component.enrollment()).toBeNull();
  });

  it('validates and confirms enrollment, then activates MFA', () => {
    const { fixture, api, notify, component } = setup();
    api.getMfaStatus.mockReturnValue(of({ enabled: false }));
    api.enrollMfa.mockReturnValue(of({ secret: 'SECRET', otpauthUri: 'otpauth://totp/x' }));
    api.confirmMfa.mockReturnValue(of(undefined));

    fixture.detectChanges();
    component.startEnroll();
    fixture.detectChanges();

    component.confirm();
    expect(api.confirmMfa).not.toHaveBeenCalled();

    component.confirmForm.setValue({ code: '123456' });
    component.confirm();
    expect(api.confirmMfa).toHaveBeenCalledWith({ code: '123456' });
    expect(component.enabled()).toBe(true);
    expect(component.enrollment()).toBeNull();
    expect(notify.success).toHaveBeenCalledWith('MFA ativado com sucesso.');
  });

  it('loads an enabled status and disables MFA with password and code', () => {
    const { fixture, api, notify, component } = setup();
    api.getMfaStatus.mockReturnValue(of({ enabled: true }));
    api.disableMfa.mockReturnValue(of(undefined));

    fixture.detectChanges();
    expect(component.enabled()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('MFA ativado');

    component.disable();
    expect(api.disableMfa).not.toHaveBeenCalled();

    component.disableForm.setValue({ password: 'Admin@123', code: '654321' });
    component.disable();
    expect(api.disableMfa).toHaveBeenCalledWith({ password: 'Admin@123', code: '654321' });
    expect(component.enabled()).toBe(false);
    expect(notify.success).toHaveBeenCalledWith('MFA desativado com sucesso.');
  });

  it('surfaces API errors on status, enrollment, confirmation and disable', () => {
    const failure = () =>
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'Falha de teste' } }),
      );
    const { fixture, api, notify, component } = setup();
    api.getMfaStatus.mockReturnValue(failure());

    fixture.detectChanges();
    expect(component.loading()).toBe(false);
    expect(notify.error).toHaveBeenCalledWith('Falha de teste');

    api.enrollMfa.mockReturnValue(failure());
    component.startEnroll();
    expect(component.busy()).toBe(false);
    expect(notify.error).toHaveBeenCalledTimes(2);

    api.enrollMfa.mockReturnValue(of({ secret: 'S', otpauthUri: 'u' }));
    component.startEnroll();
    api.confirmMfa.mockReturnValue(failure());
    component.confirmForm.setValue({ code: '123456' });
    component.confirm();
    expect(notify.error).toHaveBeenCalledTimes(3);

    api.getMfaStatus.mockReturnValue(of({ enabled: true }));
    component.ngOnInit();
    api.disableMfa.mockReturnValue(failure());
    component.disableForm.setValue({ password: 'secret', code: '123456' });
    component.disable();
    expect(component.busy()).toBe(false);
    expect(notify.error).toHaveBeenCalledTimes(4);
  });
});
