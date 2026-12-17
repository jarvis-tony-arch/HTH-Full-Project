import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { sampleChecks } from '../../testing/fixtures';
import { storeSession, TEST_API, testEnvironment } from '../../testing/test-env';
import { ChecksPage, SEARCH_DEBOUNCE_MS } from './checks-page';

describe('ChecksPage', () => {
  let fixture: ComponentFixture<ChecksPage>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(answer: object = sampleChecks(), status = 200): Promise<void> {
    localStorage.clear();
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChecksPage);
    el = fixture.nativeElement as HTMLElement;
    backend
      .expectOne(`${TEST_API}/me/checks`)
      .flush(answer, status === 200 ? {} : { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  const titles = () =>
    Array.from(el.querySelectorAll('hth-check-card h2')).map((h) => h.textContent?.trim());

  const SELECTS = {
    Shop: '.shop-select',
    Verdict: '.verdict-select',
    Sort: '.sort-select',
  } as const;

  async function select(label: keyof typeof SELECTS, option: string): Promise<void> {
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const field = await loader.getHarness(MatSelectHarness.with({ selector: SELECTS[label] }));
    await field.open();
    await field.clickOptions({ text: option });
    await fixture.whenStable();
  }

  afterEach(() => backend.verify());

  it('lists the checks newest first, with verdict and count', async () => {
    await open();
    expect(titles()).toEqual([
      'Roadster Women Solid T-shirt',
      'boAt Airdopes 141 Gen 2',
      'Samsung Galaxy S24 FE 5G',
    ]);
    expect(el.querySelector('.count')?.textContent?.trim()).toBe('3 checks');
    expect(el.querySelector('hth-check-card hth-verdict-badge')?.textContent).toContain(
      'Buy with caution',
    );
    expect(el.querySelector('hth-check-card a')?.getAttribute('href')).toBe(
      '/checks/myntra:1753418',
    );
  });

  it('searches after typing pauses', async () => {
    await open();
    const input = el.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error('no search box');
    input.value = 'galaxy';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, SEARCH_DEBOUNCE_MS + 50));
    await fixture.whenStable();

    expect(titles()).toEqual(['Samsung Galaxy S24 FE 5G']);
    expect(el.querySelector('.count')?.textContent?.trim()).toBe('Showing 1 of 3');
  });

  it('filters by shop and verdict, and sorts', async () => {
    await open();
    await select('Shop', 'Flipkart');
    expect(titles()).toEqual(['boAt Airdopes 141 Gen 2', 'Samsung Galaxy S24 FE 5G']);

    await select('Verdict', 'Avoid');
    expect(titles()).toEqual(['Samsung Galaxy S24 FE 5G']);

    await select('Verdict', 'All verdicts');
    await select('Sort', 'Oldest first');
    expect(titles()).toEqual(['Samsung Galaxy S24 FE 5G', 'boAt Airdopes 141 Gen 2']);
  });

  it('offers to clear filters when nothing matches', async () => {
    await open();
    await select('Verdict', 'Avoid');
    await select('Shop', 'Myntra');
    expect(titles()).toEqual([]);
    expect(el.textContent).toContain('No checks match');

    el.querySelector<HTMLButtonElement>('hth-state-panel button')?.click();
    await fixture.whenStable();
    expect(titles().length).toBe(3);
  });

  it('explains an empty account', async () => {
    await open([]);
    expect(el.textContent).toContain('No checks yet');
    expect(el.querySelector('.filters')).toBeNull();
  });

  it('shows the error and retries', async () => {
    await open({ detail: 'Database is asleep' }, 503);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Database is asleep');

    el.querySelector<HTMLButtonElement>('hth-state-panel button')?.click();
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());
    await fixture.whenStable();
    expect(titles().length).toBe(3);
  });
});
