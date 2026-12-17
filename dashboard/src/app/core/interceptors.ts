import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, throwError, timeout, TimeoutError } from 'rxjs';

import { ApiError, TIMEOUT_MESSAGE, toApiError } from './api-error';
import { AuthService } from './auth.service';
import { APP_ENVIRONMENT } from './environment';
import { ServerStatus } from './server-status.service';

/** A request is "slow" after this long; the waking-up message appears. */
export const SLOW_REQUEST_MS = 4_000;
/** Render can take about a minute to wake; give up a little after that. */
export const REQUEST_TIMEOUT_MS = 75_000;

function isApiRequest(url: string, apiBaseUrl: string): boolean {
  return url === apiBaseUrl || url.startsWith(`${apiBaseUrl}/`);
}

/**
 * Outermost: tracks slow API calls so the shell can say the server is waking up.
 */
export const serverStatusInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url, inject(APP_ENVIRONMENT).apiBaseUrl)) return next(req);
  const status = inject(ServerStatus);
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    status.slowStarted();
  }, SLOW_REQUEST_MS);
  return next(req).pipe(
    finalize(() => {
      clearTimeout(timer);
      if (slow) status.slowEnded();
    }),
  );
};

/**
 * Middle: gives every API call a time limit and turns every failure into an
 * ApiError with a readable message, so pages never handle raw HTTP errors.
 */
export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url, inject(APP_ENVIRONMENT).apiBaseUrl)) return next(req);
  return next(req).pipe(
    timeout({ first: REQUEST_TIMEOUT_MS }),
    catchError((err: unknown) =>
      throwError(() =>
        err instanceof TimeoutError ? new ApiError(TIMEOUT_MESSAGE, 408) : toApiError(err),
      ),
    ),
  );
};

/**
 * Innermost: adds "Authorization: Bearer <token>" to API calls while signed
 * in. If the backend answers 401 to a call that carried a token, the session
 * has expired: sign out and go to the sign-in page, then come back afterwards.
 * (A 401 from /auth/login itself, which carries no token, is just a wrong
 * password and is left for the form to show.)
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url, inject(APP_ENVIRONMENT).apiBaseUrl)) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  const location = inject(Location);
  const token = auth.token();
  const authed = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authed).pipe(
    catchError((err: unknown) => {
      if (token && err instanceof HttpErrorResponse && err.status === 401) {
        auth.signOut();
        // The address bar, not router.url: at start-up the first navigation may not
        // have finished yet, and router.url would still say "/".
        const here = location.path() || '/';
        void router.navigate(['/signin'], {
          queryParams: { returnUrl: here.startsWith('/signin') ? null : here, expired: 1 },
        });
      }
      return throwError(() => err);
    }),
  );
};
