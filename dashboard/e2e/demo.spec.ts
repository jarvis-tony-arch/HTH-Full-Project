import { expect, test } from '@playwright/test';

import { DEMO_RESULT, json, mockApi } from './mock-api';

test('a visitor opens the demo from sign-in and asks about the product', async ({ page }) => {
  let askBody: { question?: string; corpus?: unknown[] } = {};
  const unexpected = await mockApi(page, {
    'POST /ask-reviews': async (route) => {
      askBody = route.request().postDataJSON() as typeof askBody;
      await json(route, {
        question: askBody.question,
        status: 'answer',
        topic: 'value',
        headline: 'Mostly positive',
        answer: 'About 77% of buyers who mention value for money are happy with it.',
        mentions: 17,
        total: 74,
        positive_share: 0.77,
        positive: 13,
        negative: 4,
        neutral: 0,
        figures: null,
        sizing: null,
        quotes: { positive: [], negative: [], neutral: [] },
        note: null,
        suggestions: [],
        basis: 'HTH only counts and quotes what buyers wrote.',
      });
    },
  });

  await page.goto('/signin');
  await page.getByRole('link', { name: 'Try the demo' }).click();

  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.locator('.banner .tag')).toHaveText('Demo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(DEMO_RESULT.product.title);
  await expect(page.getByText(DEMO_RESULT.verdict.label, { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /How happy buyers are/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Price from/ })).toBeVisible();
  // The demo doesn't spend the server's YouTube quota.
  await expect(page.getByRole('button', { name: 'Look for newer videos' })).toHaveCount(0);

  await page.getByRole('button', { name: 'How is the value for money?' }).click();
  await expect(page.getByText('Mostly positive')).toBeVisible();
  expect(askBody.question).toBe('How is the value for money?');
  expect(askBody.corpus).toHaveLength(DEMO_RESULT.corpus?.length ?? -1);
  expect(unexpected).toEqual([]);
});
