import { Page, Route } from '@playwright/test';

import demo from '../public/assets/demo-result.json' with { type: 'json' };
import type { AnalysisResult, SavedCheck } from '../src/app/models/analysis';

/** The API the development build calls (src/environments/environment.development.ts). */
export const API = 'http://127.0.0.1:8000';

/** The same real result the demo page uses. */
export const DEMO_RESULT = demo as unknown as AnalysisResult;

export const SAVED_CHECK: SavedCheck = {
  key: 'flipkart_ACCHGG7NBBMK5GGJ',
  title: DEMO_RESULT.product.title,
  platform: DEMO_RESULT.product.platform,
  verdict_label: DEMO_RESULT.verdict.label,
  verdict_color: DEMO_RESULT.verdict.color,
  demo: false,
  checked_at: '2026-12-16T09:00:00',
  result: DEMO_RESULT,
};

type Handler = (route: Route) => Promise<void>;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Authorization, Content-Type, X-HTH-Guest',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE',
};

export function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({ status, headers: CORS, json: body });
}

/**
 * Answers API calls from `handlers` ("METHOD /path"). Anything else gets a 404
 * and is listed in the returned array, so a test can assert nothing unexpected
 * was called. Other sites (shop images) are blocked to keep tests offline.
 */
export async function mockApi(page: Page, handlers: Record<string, Handler>): Promise<string[]> {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => route.abort());
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const call = `${request.method()} ${new URL(request.url()).pathname}`;
    const handler = handlers[call];
    if (handler) {
      await handler(route);
      return;
    }
    unexpected.push(call);
    await json(route, { detail: 'Not mocked' }, 404);
  });
  return unexpected;
}
