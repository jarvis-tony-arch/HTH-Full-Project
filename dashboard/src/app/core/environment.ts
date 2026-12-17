import { InjectionToken } from '@angular/core';

import { environment } from '../../environments/environment';

/** Settings that differ between local development and production. */
export interface AppEnvironment {
  readonly production: boolean;
  /** Backend base URL, without a trailing slash. */
  readonly apiBaseUrl: string;
}

/**
 * The environment as an injectable value, so services ask for it instead of
 * importing the file, and tests can provide a fake one.
 */
export const APP_ENVIRONMENT = new InjectionToken<AppEnvironment>('APP_ENVIRONMENT', {
  providedIn: 'root',
  factory: () => environment,
});
