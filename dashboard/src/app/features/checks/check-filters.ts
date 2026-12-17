import { SavedCheck } from '../../models/analysis';

export type SortOrder = 'newest' | 'oldest';

export interface CheckFilters {
  /** Already trimmed and lowercased. */
  readonly query: string;
  /** '' means every shop. */
  readonly platform: string;
  /** '' means every verdict. */
  readonly verdict: string;
  readonly sort: SortOrder;
}

export const NO_FILTERS: CheckFilters = { query: '', platform: '', verdict: '', sort: 'newest' };

/**
 * Search, filter and sort, as one pure function: easy to test, and the page
 * just calls it inside a computed().
 */
export function applyFilters(checks: readonly SavedCheck[], f: CheckFilters): SavedCheck[] {
  const words = f.query.split(/\s+/).filter(Boolean);
  const shown = checks.filter(
    (c) =>
      (!f.platform || c.platform === f.platform) &&
      (!f.verdict || c.verdict_label === f.verdict) &&
      words.every((w) => titleOf(c).toLowerCase().includes(w)),
  );
  const direction = f.sort === 'newest' ? -1 : 1;
  return shown.sort((a, b) => direction * a.checked_at.localeCompare(b.checked_at));
}

/** The saved title, or the product title inside the result for older checks. */
export function titleOf(c: SavedCheck): string {
  return c.title || c.result.product?.title || 'Untitled product';
}

/** Distinct, sorted values for the filter menus (only what's actually in the list). */
export function optionsOf(
  checks: readonly SavedCheck[],
  pick: (c: SavedCheck) => string,
): string[] {
  return [...new Set(checks.map(pick).filter(Boolean))].sort();
}
