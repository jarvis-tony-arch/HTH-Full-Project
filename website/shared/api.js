// HTH backend calls for the website and the extension. Same endpoints and
// bodies as the app (review_api.dart, account_store.dart). Every call
// returns null (or throws an ApiError for account calls) instead of
// guessing, and callers say what's missing.

export const BASE = 'https://hth-backend-5q9g.onrender.com';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/**
 * Where the sign-in token lives: localStorage on the website,
 * chrome.storage.local in the extension. Set with useStore().
 */
let store = {
  async get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  async set(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private window: stay signed in for this page only */
    }
  },
};
export const useStore = (s) => {
  store = s;
};

const TOKEN = 'hth_token';
const USER = 'hth_user';

async function call(path, { method = 'GET', body, auth = false, identity = false, timeout = 45000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const t = await store.get(TOKEN);
    if (!t) throw new ApiError('Please sign in', 401);
    headers.Authorization = `Bearer ${t}`;
  } else if (identity) {
    // Signed in: unlimited checks. Not signed in: the install id counts free checks.
    const t = await store.get(TOKEN);
    if (t) headers.Authorization = `Bearer ${t}`;
    headers['X-HTH-Guest'] = await guestId();
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError("Couldn't reach HTH. Check your internet and try again.", 0);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && auth) {
    await signOut();
    throw new ApiError('Please sign in again', 401);
  }
  if (!res.ok) {
    let detail = '';
    let code = '';
    try {
      const j = await res.json();
      detail = typeof j.detail === 'string' ? j.detail : j.detail?.message || '';
      code = j.detail?.code || '';
    } catch {
      /* not JSON */
    }
    const e = new ApiError(detail || `Something went wrong (${res.status})`, res.status);
    e.code = code;
    throw e;
  }
  return res.json();
}

const quiet = async (fn) => {
  try {
    return await fn();
  } catch {
    return null;
  }
};

// ─── Account ───────────────────────────────────────────────────────────

export async function currentUser() {
  const raw = await store.get(USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function keep(auth) {
  await store.set(TOKEN, auth.token);
  await store.set(USER, JSON.stringify(auth.user));
  return auth.user;
}

export const signIn = async (email, password) => keep(await call('/auth/login', { method: 'POST', body: { email, password } }));
export const signUp = async (name, email, password) =>
  keep(await call('/auth/signup', { method: 'POST', body: { name, email, password } }));

export async function signOut() {
  await store.set(TOKEN, null);
  await store.set(USER, null);
}

export const listChecks = () => call('/me/checks', { auth: true });
export const deleteCheck = (key) => call(`/me/checks/${encodeURIComponent(key)}`, { method: 'DELETE', auth: true });
export const saveCheck = (key, result, checkedAt = new Date()) =>
  call('/me/checks', { method: 'PUT', auth: true, body: { key, result, demo: false, checked_at: checkedAt.toISOString() } });

export const listWatches = () => call('/me/watch', { auth: true });
export const saveWatch = (w) => call('/me/watch', { method: 'PUT', auth: true, body: w });
export const deleteWatch = (key) => call(`/me/watch/${encodeURIComponent(key)}`, { method: 'DELETE', auth: true });

// ─── Review analyser ───────────────────────────────────────────────────

/** Wakes the Render server while pages are still being read. */
export const wake = () => fetch(`${BASE}/health`).catch(() => null);

export const reviewSelectors = () => quiet(() => call('/review-selectors', { timeout: 8000 }));
export const matchProducts = (product, candidates) =>
  quiet(() => call('/match-products', { method: 'POST', body: { product, candidates }, timeout: 30000 }));
export const independentOpinions = (query) =>
  quiet(() => call('/independent-opinions', { method: 'POST', body: { query }, timeout: 30000 }));
/** The verdict; SIGNIN_REQUIRED when the free checks are used up; null on failure. */
export async function analyzeReviews(body) {
  try {
    return await call('/analyze-reviews', { method: 'POST', body, identity: true, timeout: 60000 });
  } catch (e) {
    return e.code === 'signin_required' ? SIGNIN_REQUIRED : null;
  }
}

// ─── Free checks before sign-in (same rule as the app's free_checks.dart) ─

export const FREE_CHECKS = 3;
export const SIGNIN_REQUIRED = Object.freeze({ signin_required: true });
const GUEST = 'hth_guest';
const FREE = 'hth_free_checks';

/** A random install id (no personal data), made once per browser. */
export async function guestId() {
  let id = await store.get(GUEST);
  if (!id) {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    id = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    await store.set(GUEST, id);
  }
  return id;
}

async function freeState() {
  try {
    const s = JSON.parse((await store.get(FREE)) || '{}');
    return { used: Array.isArray(s.used) ? s.used : [], serverLeft: Number.isInteger(s.serverLeft) ? s.serverLeft : null };
  } catch {
    return { used: [], serverLeft: null };
  }
}

/** Free checks left in this browser (the server's count when it says fewer). */
export async function freeChecksLeft() {
  const s = await freeState();
  const local = Math.max(0, FREE_CHECKS - s.used.length);
  return s.serverLeft == null ? local : Math.min(local, s.serverLeft);
}

/** May this product ("platform:id") be checked now? */
export async function mayCheck(key) {
  if (await currentUser()) return true;
  const s = await freeState();
  return s.used.includes(key) || (await freeChecksLeft()) > 0;
}

/** A finished check: a real verdict uses up a free check (same product again doesn't). */
export async function noteResult(key, result) {
  if (await currentUser()) return;
  const s = await freeState();
  if (result?.verdict?.label !== 'Not enough reviews' && !s.used.includes(key)) s.used.push(key);
  if (Number.isInteger(result?.free_checks_left)) s.serverLeft = result.free_checks_left;
  await store.set(FREE, JSON.stringify(s));
}

/** The server said the free checks are used up. */
export async function freeChecksUsedUp() {
  const s = await freeState();
  s.serverLeft = 0;
  await store.set(FREE, JSON.stringify(s));
}
export const askReviews = (question, corpus, category) =>
  quiet(() => call('/ask-reviews', { method: 'POST', body: { question, corpus, category }, timeout: 30000 }));
