import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { ACCOUNT_RULES } from '../../models/account';

/** Email check with the backend's own pattern (auth_service.EMAIL_RE). */
export const hthEmail: ValidatorFn = (
  control: AbstractControl<string>,
): ValidationErrors | null => {
  const value = (control.value ?? '').trim().toLowerCase();
  if (!value) return null; // "required" reports empty fields
  return ACCOUNT_RULES.emailPattern.test(value) ? null : { email: true };
};

/** Required after trimming spaces, like the backend's name check. */
export const notBlank: ValidatorFn = (control: AbstractControl<string>): ValidationErrors | null =>
  (control.value ?? '').trim() ? null : { required: true };

/** Maximum length after trimming spaces. */
export function maxTrimmedLength(max: number): ValidatorFn {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const length = (control.value ?? '').trim().length;
    return length > max ? { maxlength: { requiredLength: max, actualLength: length } } : null;
  };
}
