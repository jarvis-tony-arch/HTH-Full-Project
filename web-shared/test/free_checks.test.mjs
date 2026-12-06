// node --test web-shared/test — same rule as the app (free_checks_test.dart)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../api.js';

let mem;
beforeEach(() => {
  mem = new Map();
  api.useStore({ get: async (k) => mem.get(k) ?? null, set: async (k, v) => (v == null ? mem.delete(k) : mem.set(k, v)) });
});
const verdict = (label, left) => ({ verdict: { label }, ...(left == null ? {} : { free_checks_left: left }) });

test('three different products are free, the fourth is not', async () => {
  for (const k of ['amazon:A', 'amazon:B', 'amazon:C']) {
    assert.equal(await api.mayCheck(k), true);
    await api.noteResult(k, verdict('Good buy'));
  }
  assert.equal(await api.freeChecksLeft(), 0);
  assert.equal(await api.mayCheck('amazon:D'), false);
  assert.equal(await api.mayCheck('amazon:B'), true, 'the same product again stays free');
});

test('"Not enough reviews" does not use one up; signed-in people are unlimited', async () => {
  await api.noteResult('amazon:A', verdict('Not enough reviews'));
  assert.equal(await api.freeChecksLeft(), 3);
  await api.freeChecksUsedUp();
  assert.equal(await api.mayCheck('amazon:Z'), false);
  mem.set('hth_user', JSON.stringify({ id: 1, name: 'x' }));
  assert.equal(await api.mayCheck('amazon:Z'), true);
});

test("the server's count wins when it says fewer are left", async () => {
  await api.noteResult('amazon:A', verdict('Good buy', 0));
  assert.equal(await api.freeChecksLeft(), 0);
});

test('the install id is made once, 24 hex characters', async () => {
  const a = await api.guestId();
  assert.match(a, /^[0-9a-f]{24}$/);
  assert.equal(await api.guestId(), a);
});

test('analyzeReviews sends the install id and asks for sign-in on a 403', async () => {
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push(init.headers);
    return new Response(JSON.stringify({ detail: { code: 'signin_required', message: 'Sign in' } }), { status: 403 });
  };
  assert.equal(await api.analyzeReviews({}), api.SIGNIN_REQUIRED);
  assert.match(seen[0]['X-HTH-Guest'], /^[0-9a-f]{24}$/);
  assert.equal(seen[0].Authorization, undefined);
  globalThis.fetch = async () => new Response('{}', { status: 500 });
  assert.equal(await api.analyzeReviews({}), null);
});
