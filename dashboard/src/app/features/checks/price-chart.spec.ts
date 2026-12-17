import { dayLabel, dayToMs, tickDays } from './price-chart';

describe('price chart dates', () => {
  it("keeps an IST day on the same day whatever the viewer's timezone", () => {
    expect(dayToMs('2026-12-02')).toBe(Date.UTC(2026, 11, 2));
    expect(dayLabel(dayToMs('2026-12-02'))).toBe('2 Dec');
    expect(dayLabel(dayToMs('2026-01-31'))).toBe('31 Jan');
  });

  it('spaces days by real time', () => {
    expect(dayToMs('2026-12-16') - dayToMs('2026-12-02')).toBe(14 * 86_400_000);
  });
});

describe('tickDays', () => {
  it('labels every day when there are few', () => {
    expect(tickDays([1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('spreads at most six labels, keeping the first and last day', () => {
    const days = Array.from({ length: 20 }, (_, i) => i * 10);
    const ticks = tickDays(days);
    expect(ticks.length).toBe(6);
    expect(ticks[0]).toBe(0);
    expect(ticks[5]).toBe(190);
  });
});
