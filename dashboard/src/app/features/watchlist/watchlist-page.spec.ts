import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { makeWatch } from '../../testing/fixtures';
import { storeSession, TEST_API, testEnvironment } from '../../testing/test-env';
import { WatchlistPage } from './watchlist-page';

const WATCHES = [
  makeWatch(),
  makeWatch({
    key: 'myntra:1753418',
    url: 'https://www.myntra.com/1753418',
    title: 'Roadster T-shirt',
    platform: 'myntra',
    start_price: null,
  }),
];

describe('WatchlistPage', () => {
  let fixture: ComponentFixture<WatchlistPage>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(answer: object = WATCHES, status = 200): Promise<void> {
    localStorage.clear();
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WatchlistPage);
    el = fixture.nativeElement as HTMLElement;
    TestBed.tick();
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    backend
      .expectOne(`${TEST_API}/me/watch`)
      .flush(answer, status === 200 ? {} : { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  const titles = () => Array.from(el.querySelectorAll('li h2')).map((h) => h.textContent?.trim());

  afterEach(() => {
    backend.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('lists watched products', async () => {
    await open();
    expect(titles()).toEqual(['boAt Airdopes 141 Gen 2', 'Roadster T-shirt']);
    expect(el.querySelector('.count')?.textContent?.trim()).toBe('2 products');
    const meta = el.querySelector('.meta')?.textContent ?? '';
    expect(meta).toContain('Flipkart · watching since 10 Dec 2026');
    expect(meta).toContain('₹999 when you started');
    expect(el.querySelectorAll('.meta')[1].textContent).not.toContain('when you started');
    const link = el.querySelector<HTMLAnchorElement>('a[target="_blank"]');
    expect(link?.rel).toBe('noopener noreferrer');
  });

  it('removes a product after confirmation', async () => {
    await open();
    el.querySelector<HTMLButtonElement>('button.remove')?.click();
    await fixture.whenStable();
    const dialog = document.querySelector('mat-dialog-container');
    expect(dialog?.textContent).toContain('Stop watching?');
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find((b) => b.textContent?.trim() === 'Stop watching')
      ?.click();
    await fixture.whenStable();

    const req = backend.expectOne(`${TEST_API}/me/watch/flipkart%3AACCHGG7NBBMK5GGJ`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: true });
    await fixture.whenStable();
    expect(titles()).toEqual(['Roadster T-shirt']);
  });

  it('keeps the product when removing fails', async () => {
    await open();
    el.querySelector<HTMLButtonElement>('button.remove')?.click();
    await fixture.whenStable();
    Array.from(document.querySelectorAll('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Stop watching')
      ?.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    backend
      .expectOne(`${TEST_API}/me/watch/flipkart%3AACCHGG7NBBMK5GGJ`)
      .flush({ detail: 'Server error' }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(titles().length).toBe(2);
  });

  it('explains an empty watchlist', async () => {
    await open([]);
    expect(el.textContent).toContain("You're not watching anything yet");
  });

  it('shows the error and retries', async () => {
    await open({ detail: 'Database is asleep' }, 503);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Database is asleep');
    el.querySelector<HTMLButtonElement>('hth-state-panel button')?.click();
    TestBed.tick();
    backend.expectOne(`${TEST_API}/me/watch`).flush(WATCHES);
    await fixture.whenStable();
    expect(titles().length).toBe(2);
  });
});
