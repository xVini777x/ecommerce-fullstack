import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideEye,
  lucideEyeOff,
  lucideLoaderCircle,
  lucideLock,
  lucideMail,
  lucideShieldCheck,
  lucideSparkles,
} from '@ng-icons/lucide';
import { AuthStore } from '../../core/stores/auth.store';
import { AuthAside } from '../../shared/auth-aside/auth-aside';

type DemoRole = 'customer' | 'admin';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, NgIcon, AuthAside],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideEye,
      lucideEyeOff,
      lucideLoaderCircle,
      lucideLock,
      lucideMail,
      lucideShieldCheck,
      lucideSparkles,
    }),
  ],
  templateUrl: './login.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly auth = this.authStore;
  protected readonly showPassword = signal(false);
  protected readonly expired = signal(false);
  protected readonly redirect = signal<string | null>(null);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly mfaForm = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.expired.set(params.get('expired') === '1');
    const redirect = params.get('redirect');
    this.redirect.set(
      redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null,
    );
  }

  protected submit(): void {
    this.authStore.clearError();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.authStore.login({ email: email.trim(), password }, () => {
      void this.router.navigateByUrl(this.redirect() ?? '/');
    });
  }

  protected submitMfa(): void {
    this.authStore.clearError();
    if (this.mfaForm.invalid) {
      this.mfaForm.markAllAsTouched();
      return;
    }
    const { code } = this.mfaForm.getRawValue();
    this.authStore.verifyMfa(code.trim(), () => {
      void this.router.navigateByUrl(this.redirect() ?? '/');
    });
  }

  protected cancelMfa(): void {
    this.mfaForm.reset();
    this.authStore.cancelMfa();
  }

  protected fillDemo(role: DemoRole): void {
    const credentials =
      role === 'admin'
        ? { email: 'admin@ecommerce.com', password: 'Admin@123' }
        : { email: 'customer@ecommerce.com', password: 'Customer@123' };
    this.form.setValue(credentials);
    this.form.markAsUntouched();
    this.showPassword.set(false);
    this.authStore.clearError();
  }
}
