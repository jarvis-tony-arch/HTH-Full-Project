import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';

import { ApiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { safeReturnUrl } from '../../core/return-url';
import { hthEmail } from './validators';

@Component({
  selector: 'hth-sign-in-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth-form.scss',
  template: `
    <section class="card" aria-labelledby="signin-title">
      <h1 id="signin-title">Sign in</h1>
      <p class="lead">Use the same HTH account as the app and the Chrome extension.</p>

      @if (expired()) {
        <p class="notice" role="status">Your session ended. Please sign in again.</p>
      }
      @if (serverError(); as message) {
        <p class="server-error" role="alert">
          <mat-icon aria-hidden="true">error</mat-icon>
          <span>{{ message }}</span>
        </p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field appearance="outline">
          <mat-label>Email</mat-label>
          <input matInput formControlName="email" type="email" autocomplete="email" required />
          @if (form.controls.email.hasError('required')) {
            <mat-error>Please enter your email</mat-error>
          } @else if (form.controls.email.hasError('email')) {
            <mat-error>Please enter a valid email address</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Password</mat-label>
          <input
            matInput
            formControlName="password"
            [type]="showPassword() ? 'text' : 'password'"
            autocomplete="current-password"
            required
          />
          <button
            mat-icon-button
            matSuffix
            type="button"
            (click)="showPassword.set(!showPassword())"
            [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
            [attr.aria-pressed]="showPassword()"
          >
            <mat-icon aria-hidden="true">{{
              showPassword() ? 'visibility_off' : 'visibility'
            }}</mat-icon>
          </button>
          @if (form.controls.password.hasError('required')) {
            <mat-error>Please enter your password</mat-error>
          }
        </mat-form-field>

        <button mat-flat-button class="submit" type="submit" [disabled]="pending()">
          @if (pending()) {
            <mat-spinner diameter="20" aria-label="Signing in" />
          } @else {
            Sign in
          }
        </button>
      </form>

      <p class="switch">
        New to HTH?
        <a routerLink="/signup" [queryParams]="{ returnUrl: returnUrl() ?? null }"
          >Create an account</a
        >
      </p>

      <div class="demo">
        <a mat-stroked-button routerLink="/demo" class="demo-link">
          <mat-icon aria-hidden="true">play_circle</mat-icon>
          Try the demo
        </a>
        <p>See a real HTH check without an account.</p>
      </div>
    </section>
  `,
})
export class SignInPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** From the query string (?returnUrl=/checks/abc&expired=1), via router input binding. */
  readonly returnUrl = input<string>();
  readonly expired = input<boolean, unknown>(false, { transform: (v: unknown) => !!v });

  protected readonly pending = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, hthEmail]],
    password: ['', [Validators.required]],
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.pending.set(true);
    this.serverError.set(null);
    this.auth.signIn(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (err: unknown) => {
        this.pending.set(false);
        this.serverError.set(
          err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.',
        );
      },
    });
  }
}
