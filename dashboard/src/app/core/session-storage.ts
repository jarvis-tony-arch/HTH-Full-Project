import { Injectable } from '@angular/core';

import { User } from '../models/account';

/** A signed-in session: the backend's token and who it belongs to. */
export interface Session {
  readonly token: string;
  readonly user: User;
}

const KEY = 'hth_insights.session';

/**
 * Keeps the session in localStorage so a page refresh doesn't sign you out.
 * See docs/DESIGN.md ("Token storage") for why localStorage and not memory or
 * a cookie. Every call is wrapped in try/catch: storage can be blocked (some
 * private windows), and then you simply stay signed in for this tab only.
 */
@Injectable({ providedIn: 'root' })
export class SessionStorage {
  load(): Session | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? parseSession(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  save(session: Session): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(session));
    } catch {
      /* storage blocked: the session lives in memory only */
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nothing to clear */
    }
  }
}

/** Accepts only a well-formed session; anything else counts as signed out. */
function parseSession(x: unknown): Session | null {
  if (typeof x !== 'object' || x === null) return null;
  const s = x as Record<string, unknown>;
  const u = s['user'] as Record<string, unknown> | null | undefined;
  if (
    typeof s['token'] !== 'string' ||
    !s['token'] ||
    typeof u !== 'object' ||
    u === null ||
    typeof u['id'] !== 'number' ||
    typeof u['name'] !== 'string' ||
    typeof u['email'] !== 'string'
  ) {
    return null;
  }
  return { token: s['token'], user: { id: u['id'], name: u['name'], email: u['email'] } };
}
