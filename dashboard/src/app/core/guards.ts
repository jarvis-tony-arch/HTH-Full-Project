import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Account pages: signed out, you go to the sign-in page, which brings you back
 * here (returnUrl) afterwards.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isSignedIn()) return true;
  return inject(Router).createUrlTree(['/signin'], { queryParams: { returnUrl: state.url } });
};

/** Sign-in and sign-up pages: already signed in, go straight to your checks. */
export const guestGuard: CanActivateFn = () => {
  if (!inject(AuthService).isSignedIn()) return true;
  return inject(Router).createUrlTree(['/checks']);
};
