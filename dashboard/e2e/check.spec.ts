import { expect, test } from '@playwright/test';

import { DEMO_RESULT, json, mockApi, SAVED_CHECK } from './mock-api';

const USER = { id: 1, name: 'Test Shopper', email: 'shopper@example.test' };
const TOKEN = 'e2e-test-token';

test('sign in, open a saved check and see its price chart', async ({ page }) => {
  let priceUrl = '';
  let priceAuth = '';
  const unexpected = await mockApi(page, {
    'POST /auth/login': (route) => json(route, { token: TOKEN, user: USER }),
    'GET /auth/me': (route) => json(route, USER),
    'GET /me/checks': (route) => json(route, [SAVED_CHECK]),
    'GET /products/price-history': async (route) => {
      priceUrl = new URL(route.request().url()).searchParams.get('url') ?? '';
      priceAuth = (await route.request().headerValue('authorization')) ?? '';
      await json(route, {
        key: 'flipkart:ACCHGG7NBBMK5GGJ',
        platform: 'flipkart',
        window_days: 90,
        status: 'lowest',
        advice: 'good_time',
        headline: 'Lowest price HTH has seen',
        detail: '₹949 is the lowest price seen (usually ₹1,049).',
        latest: { price: 949, observed_at: '2026-12-16T09:00:00' },
        typical: 1049,
        lowest: { price: 949, date: '2026-12-16' },
        highest: 1099,
        days_seen: 4,
        since: '2026-11-20',
        history: [
          { date: '2026-11-20', price: 1099 },
          { date: '2026-11-28', price: 1049 },
          { date: '2026-12-04', price: 1049 },
          { date: '2026-12-16', price: 949 },
        ],
        observations: [],
        note: 'Prices are the ones shown on the shop page when the product was checked with HTH.',
      });
    },
  });

  await page.goto('/checks');
  await expect(page).toHaveURL(/\/signin/); // the guard sends signed-out visitors to sign in

  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password', { exact: true }).fill('e2e-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();

  await expect(page).toHaveURL(/\/checks$/);
  await page.getByRole('link', { name: /boAt Airdopes 141/ }).click();

  await expect(page).toHaveURL(/\/checks\/flipkart_ACCHGG7NBBMK5GGJ$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(DEMO_RESULT.product.title);
  await expect(page.getByText('Lowest price HTH has seen')).toBeVisible();
  const chart = page.getByRole('img', { name: /^Price from/ });
  await expect(chart).toBeVisible();
  await expect(chart).toHaveAttribute('aria-label', /usually ₹1,049/);

  expect(priceUrl).toBe(DEMO_RESULT.product.url);
  expect(priceAuth).toBe(`Bearer ${TOKEN}`);
  expect(unexpected).toEqual([]);
});
