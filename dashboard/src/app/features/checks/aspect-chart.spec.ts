import { Aspect } from '../../models/analysis';
import { makeResult } from '../../testing/fixtures';
import { aspectRows, shareColor } from './aspect-chart';

const aspect = (
  label: string,
  positive: number,
  negative: number,
  share: number | null,
): Aspect => ({
  label,
  mentions: positive + negative + 2,
  positive,
  negative,
  positive_share: share,
  quotes: { positive: [], negative: [] },
});

describe('aspectRows', () => {
  it('uses the star-balanced share, not raw counts (same as the app)', () => {
    const rows = aspectRows({ aspects: { value: aspect('Value for money', 8, 9, 0.76) } });
    expect(rows[0].share).toBe(0.76);
    expect(rows[0].rated).toBe(17);
  });

  it('hides topics with fewer than 3 rated mentions, most-mentioned first', () => {
    const rows = aspectRows({
      aspects: {
        ...makeResult().aspects,
        value: aspect('Value for money', 30, 9, 0.77),
        fit: aspect('Fit', 1, 1, 0.5),
      },
    });
    expect(rows.map((r) => r.label)).toEqual(['Value for money', 'Quality']);
  });

  it('puts product-specific topics first and keeps only the always-shown broad ones', () => {
    const rows = aspectRows({
      aspects: {
        quality: aspect('Quality', 10, 2, 0.8),
        durability: aspect('Durability', 0, 5, 0),
      },
      details: [{ ...aspect('Battery', 12, 3, 0.8), key: 'battery' }],
    });
    expect(rows.map((r) => r.label)).toEqual(['Battery', 'Durability']);
  });

  it('copes with a result that has no aspects', () => {
    expect(aspectRows({ aspects: {} })).toEqual([]);
  });

  it('colours bars like the app: good, mixed, bad', () => {
    expect(shareColor(0.8)).toBe('#5ed39a');
    expect(shareColor(0.5)).toBe('#f5be5b');
    expect(shareColor(0.2)).toBe('#ff7b8a');
  });
});
