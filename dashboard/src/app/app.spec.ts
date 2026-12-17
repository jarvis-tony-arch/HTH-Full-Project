import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';

describe('App shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    });
  });

  it('shows the top bar with links to Checks and Watchlist', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const nav = el.querySelector('nav[aria-label="Main"]');
    const links = Array.from(nav?.querySelectorAll('a') ?? []).map((a) => ({
      text: a.textContent?.replace(/\s+/g, ' ').trim(),
      href: a.getAttribute('href'),
    }));

    expect(links).toEqual([
      { text: 'inventory_2 Checks', href: '/checks' },
      { text: 'notifications Watchlist', href: '/watchlist' },
    ]);
    expect(el.querySelector('main#main')).not.toBeNull();
  });

  it('redirects the home page to /checks', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/checks');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Saved checks');
  });

  it('lazy-loads the watchlist page', async () => {
    const harness = await RouterTestingHarness.create('/watchlist');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Watchlist');
  });

  it('shows "Page not found" for an unknown address', async () => {
    const harness = await RouterTestingHarness.create('/no-such-page');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Page not found');
  });
});
