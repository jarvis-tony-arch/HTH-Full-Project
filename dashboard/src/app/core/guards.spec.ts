import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { storeSession } from '../testing/test-env';
import { authGuard, guestGuard } from './guards';

@Component({ template: 'page' })
class Page {}

describe('route guards', () => {
  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'signin', component: Page, canActivate: [guestGuard] },
          { path: 'checks', component: Page },
          { path: 'watchlist', component: Page, canActivate: [authGuard] },
        ]),
      ],
    });
  }

  beforeEach(() => localStorage.clear());

  it('authGuard sends a signed-out visitor to sign-in with a returnUrl', async () => {
    setup();
    await RouterTestingHarness.create('/watchlist');
    expect(TestBed.inject(Router).url).toBe('/signin?returnUrl=%2Fwatchlist');
  });

  it('authGuard lets a signed-in user through', async () => {
    storeSession();
    setup();
    await RouterTestingHarness.create('/watchlist');
    expect(TestBed.inject(Router).url).toBe('/watchlist');
  });

  it('guestGuard sends a signed-in user from sign-in to their checks', async () => {
    storeSession();
    setup();
    await RouterTestingHarness.create('/signin');
    expect(TestBed.inject(Router).url).toBe('/checks');
  });

  it('guestGuard shows sign-in to a signed-out visitor', async () => {
    setup();
    await RouterTestingHarness.create('/signin');
    expect(TestBed.inject(Router).url).toBe('/signin');
  });
});
