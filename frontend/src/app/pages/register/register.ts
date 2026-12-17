import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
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
  lucideUser,
  lucideUserPlus,
} from '@ng-icons/lucide';
import { AuthStore } from '../../core/stores/auth.store';
import { AuthAside } from '../../shared/auth-aside/auth-aside';

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  return password === confirmPassword ? null : { passwordsMismatch: true };
}

@Component({
  selector: 'app-register',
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
      lucideUser,
      lucideUserPlus,
    }),
  ],
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly auth = this.authStore;
  protected readonly showPassword = signal(false);
  protected readonly redirect = signal<string | null>(null);

  protected readonly form = this.fb.group(
    {
      name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(180)]],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(100),
          Validators.pattern(PASSWORD_PATTERN),
        ],
      ],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  ngOnInit(): void {
    const redirect = this.route.snapshot.queryParamMap.get('redirect');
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
    const { name, email, password } = this.form.getRawValue();
    this.authStore.register(
      { name: name.trim(), email: email.trim().toLowerCase(), password },
      () => {
        void this.router.navigateByUrl(this.redirect() ?? '/');
      },
    );
  }
}
