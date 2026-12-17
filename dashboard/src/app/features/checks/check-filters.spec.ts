import { sampleChecks } from '../../testing/fixtures';
import { applyFilters, NO_FILTERS, optionsOf, titleOf } from './check-filters';

const keys = (list: { key: string }[]) => list.map((c) => c.key);

describe('applyFilters', () => {
  const checks = sampleChecks();

  it('sorts newest first by default', () => {
    expect(keys(applyFilters(checks, NO_FILTERS))).toEqual([
      'myntra:1753418',
      'flipkart:ACCHGG7NBBMK5GGJ',
      'flipkart:MOBH4ZG3Z5NCBW2H',
    ]);
  });

  it('can sort oldest first', () => {
    expect(keys(applyFilters(checks, { ...NO_FILTERS, sort: 'oldest' }))[0]).toBe(
      'flipkart:MOBH4ZG3Z5NCBW2H',
    );
  });

  it('searches titles, every word, ignoring case', () => {
    expect(keys(applyFilters(checks, { ...NO_FILTERS, query: 'galaxy fe' }))).toEqual([
      'flipkart:MOBH4ZG3Z5NCBW2H',
    ]);
    expect(applyFilters(checks, { ...NO_FILTERS, query: 'galaxy shirt' })).toEqual([]);
  });

  it('filters by shop and by verdict together', () => {
    expect(
      keys(applyFilters(checks, { ...NO_FILTERS, platform: 'flipkart', verdict: 'Avoid' })),
    ).toEqual(['flipkart:MOBH4ZG3Z5NCBW2H']);
  });

  it('does not change the list it was given', () => {
    const before = keys(checks);
    applyFilters(checks, { ...NO_FILTERS, sort: 'oldest' });
    expect(keys(checks)).toEqual(before);
  });

  it('builds filter menus from what is in the list', () => {
    expect(optionsOf(checks, (c) => c.platform)).toEqual(['flipkart', 'myntra']);
    expect(optionsOf(checks, (c) => c.verdict_label)).toEqual([
      'Avoid',
      'Buy with caution',
      'Good buy',
    ]);
  });

  it('falls back to the product title for older saved checks', () => {
    expect(titleOf({ ...checks[0], title: '' })).toBe('boAt Airdopes 141 Gen 2');
  });
});
