import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';
import { ServerStatus } from './core/server-status.service';
import { storeSession, testEnvironment } from './testing/test-env';

describe('App shell', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function setup(): void {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        testEnvironment,
      ],
    });
  }

  it('signed out: shows a Sign in button and no navigation', async () => {
    setup();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('nav[aria-label="Main"]')).toBeNull();
    expect(el.querySelector('a[href="/signin"]')?.textContent?.trim()).toBe('Sign in');
  });

  it('signed in: shows Checks, Watchlist and the account button', async () => {
    storeSession();
    setup();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const links = Array.from(el.querySelectorAll('nav[aria-label="Main"] a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toEqual(['/checks', '/watchlist']);
    expect(el.querySelector('button[aria-label="Account: Alice"]')?.textContent?.trim()).toBe('A');
  });

  it('sends a signed-out visitor from / to sign-in', async () => {
    setup();
    await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/signin?returnUrl=%2Fchecks');
  });

  it('opens the checks page for a signed-in user', async () => {
    storeSession();
    setup();
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Saved checks');
  });

  it('shows "Page not found" for an unknown address', async () => {
    setup();
    const harness = await RouterTestingHarness.create('/no-such-page');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Page not found');
  });

  it('tells the user when the server is waking up', async () => {
    setup();
    const fixture = TestBed.createComponent(App);
    TestBed.inject(ServerStatus).slowStarted();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Waking up the HTH server',
    );
  });
});
