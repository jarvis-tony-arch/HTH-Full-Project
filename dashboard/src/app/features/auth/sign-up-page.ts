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
import { ACCOUNT_RULES } from '../../models/account';
import { hthEmail, maxTrimmedLength, notBlank } from './validators';

@Component({
  selector: 'hth-sign-up-page',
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
    <section class="card" aria-labelledby="signup-title">
      <h1 id="signup-title">Create your HTH account</h1>
      <p class="lead">One account for the app, the Chrome extension and this dashboard.</p>

      @if (serverError(); as error) {
        <p class="server-error" role="alert">
          <mat-icon aria-hidden="true">error</mat-icon>
          <span>
            {{ error.message }}
            @if (error.status === 409) {
              <a routerLink="/signin" [queryParams]="{ returnUrl: returnUrl() ?? null }">Sign in</a>
            }
          </span>
        </p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" autocomplete="name" required />
          @if (form.controls.name.hasError('required')) {
            <mat-error>Please enter your name</mat-error>
          } @else if (form.controls.name.hasError('maxlength')) {
            <mat-error
              >Please use a shorter name (at most {{ rules.nameMaxLength }} characters)</mat-error
            >
          }
        </mat-form-field>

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
            autocomplete="new-password"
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
          <mat-hint>At least {{ rules.passwordMinLength }} characters</mat-hint>
          @if (form.controls.password.hasError('required')) {
            <mat-error>Please choose a password</mat-error>
          } @else if (form.controls.password.hasError('minlength')) {
            <mat-error>Password needs at least {{ rules.passwordMinLength }} characters</mat-error>
          } @else if (form.controls.password.hasError('maxlength')) {
            <mat-error>Password is too long</mat-error>
          }
        </mat-form-field>

        <button mat-flat-button class="submit" type="submit" [disabled]="pending()">
          @if (pending()) {
            <mat-spinner diameter="20" aria-label="Creating your account" />
          } @else {
            Create account
          }
        </button>
      </form>

      <p class="switch">
        Already have an account?
        <a routerLink="/signin" [queryParams]="{ returnUrl: returnUrl() ?? null }">Sign in</a>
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
export class SignUpPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly returnUrl = input<string>();

  protected readonly rules = ACCOUNT_RULES;
  protected readonly pending = signal(false);
  protected readonly serverError = signal<ApiError | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [notBlank, maxTrimmedLength(ACCOUNT_RULES.nameMaxLength)]],
    email: ['', [Validators.required, hthEmail]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(ACCOUNT_RULES.passwordMinLength),
        Validators.maxLength(ACCOUNT_RULES.passwordMaxLength),
      ],
    ],
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.pending.set(true);
    this.serverError.set(null);
    this.auth.signUp(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (err: unknown) => {
        this.pending.set(false);
        this.serverError.set(
          err instanceof ApiError ? err : new ApiError('Sign-up failed. Please try again.', -1),
        );
      },
    });
  }
}
