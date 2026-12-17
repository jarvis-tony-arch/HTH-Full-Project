import { Provider } from '@angular/core';

import { APP_ENVIRONMENT, AppEnvironment } from '../core/environment';

/** A fake backend address for tests, so no test can reach the real server. */
export const TEST_API = 'https://api.test';

export const testEnvironment: Provider = {
  provide: APP_ENVIRONMENT,
  useValue: { production: false, apiBaseUrl: TEST_API } satisfies AppEnvironment,
};

export const SESSION_KEY = 'hth_insights.session';

export const ALICE = { id: 7, name: 'Alice', email: 'alice@example.com' } as const;

/** Puts a signed-in session in localStorage, as if from an earlier visit. */
export function storeSession(token = 'tok-123', user = ALICE): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
}
