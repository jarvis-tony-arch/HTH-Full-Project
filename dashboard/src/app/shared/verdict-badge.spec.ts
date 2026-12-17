import { TestBed } from '@angular/core/testing';

import { VerdictBadge } from './verdict-badge';

describe('VerdictBadge', () => {
  async function render(label: string, color: string): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(VerdictBadge);
    fixture.componentRef.setInput('label', label);
    fixture.componentRef.setInput('color', color);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it.each([
    ['Good buy', 'green', 'good', 'thumb_up'],
    ['Buy with caution', 'amber', 'caution', 'error'],
    ['Avoid', 'red', 'bad', 'thumb_down'],
    ['Not enough reviews', 'grey', 'neutral', 'help'],
  ])('shows "%s" (%s) with the %s style and an icon', async (label, color, tone, icon) => {
    const el = await render(label, color);
    expect(el.classList).toContain(tone);
    expect(el.querySelector('span')?.textContent).toBe(label);
    expect(el.querySelector('mat-icon')?.textContent?.trim()).toBe(icon);
  });

  it('never shows an empty pill', async () => {
    const el = await render('', '');
    expect(el.textContent).toContain('No verdict');
  });
});
