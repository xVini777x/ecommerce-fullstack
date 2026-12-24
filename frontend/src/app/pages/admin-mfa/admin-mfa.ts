import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideLoaderCircle,
  lucideLock,
  lucideShieldCheck,
  lucideSparkles,
} from '@ng-icons/lucide';
import { MfaEnrollResponse } from '../../core/models/auth.models';
import { AuthApiService } from '../../core/services/auth-api.service';
import { NotificationService } from '../../core/services/notification.service';
import { getErrorMessage } from '../../core/utils/http-error';

@Component({
  selector: 'app-admin-mfa',
  imports: [ReactiveFormsModule, RouterLink, NgIcon],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideLoaderCircle,
      lucideLock,
      lucideShieldCheck,
      lucideSparkles,
    }),
  ],
  templateUrl: './admin-mfa.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMfaPage implements OnInit {
  private readonly api = inject(AuthApiService);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly enabled = signal(false);
  protected readonly enrollment = signal<MfaEnrollResponse | null>(null);

  protected readonly confirmForm = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  protected readonly disableForm = this.fb.group({
    password: ['', [Validators.required]],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  ngOnInit(): void {
    this.api.getMfaStatus().subscribe({
      next: (status) => {
        this.enabled.set(status.enabled);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.error(getErrorMessage(error));
      },
    });
  }

  protected startEnroll(): void {
    this.busy.set(true);
    this.api.enrollMfa().subscribe({
      next: (response) => {
        this.busy.set(false);
        this.enrollment.set(response);
        this.confirmForm.reset();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notify.error(getErrorMessage(error));
      },
    });
  }

  protected cancelEnroll(): void {
    this.enrollment.set(null);
    this.confirmForm.reset();
  }

  protected confirm(): void {
    if (this.confirmForm.invalid) {
      this.confirmForm.markAllAsTouched();
      return;
    }
    const { code } = this.confirmForm.getRawValue();
    this.busy.set(true);
    this.api.confirmMfa({ code: code.trim() }).subscribe({
      next: () => {
        this.busy.set(false);
        this.enabled.set(true);
        this.enrollment.set(null);
        this.confirmForm.reset();
        this.notify.success('MFA ativado com sucesso.');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notify.error(getErrorMessage(error));
      },
    });
  }

  protected disable(): void {
    if (this.disableForm.invalid) {
      this.disableForm.markAllAsTouched();
      return;
    }
    const { password, code } = this.disableForm.getRawValue();
    this.busy.set(true);
    this.api.disableMfa({ password, code: code.trim() }).subscribe({
      next: () => {
        this.busy.set(false);
        this.enabled.set(false);
        this.disableForm.reset();
        this.notify.success('MFA desativado com sucesso.');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notify.error(getErrorMessage(error));
      },
    });
  }
}
