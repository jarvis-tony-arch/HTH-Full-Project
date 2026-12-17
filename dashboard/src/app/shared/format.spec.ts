import { parseServerDate, percent, rupees, safeExternalUrl, shopName, verdictTone } from './format';

describe('format helpers', () => {
  it('reads backend times as UTC even without a timezone', () => {
    expect(parseServerDate('2026-12-11T09:30:00').toISOString()).toBe('2026-12-11T09:30:00.000Z');
    expect(parseServerDate('2026-12-11T09:30:00+05:30').toISOString()).toBe(
      '2026-12-11T04:00:00.000Z',
    );
  });

  it('formats rupees with Indian digit grouping', () => {
    expect(rupees(129999)).toBe('₹1,29,999');
    expect(rupees(999)).toBe('₹999');
  });

  it('formats a share as a whole percentage', () => {
    expect(percent(0.531)).toBe('53%');
  });

  it('names shops', () => {
    expect(shopName('ajio')).toBe('AJIO');
    expect(shopName('meesho')).toBe('Meesho');
    expect(shopName('')).toBe('Unknown shop');
  });

  it('only allows http(s) links out', () => {
    expect(safeExternalUrl('https://www.myntra.com/1753418')).toBe(
      'https://www.myntra.com/1753418',
    );
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });

  it.each([
    ['green', 'good'],
    ['amber', 'caution'],
    ['yellow', 'caution'],
    ['red', 'bad'],
    ['grey', 'neutral'],
    ['', 'neutral'],
  ])('maps verdict colour %s to %s', (color, tone) => {
    expect(verdictTone(color)).toBe(tone);
  });
});
