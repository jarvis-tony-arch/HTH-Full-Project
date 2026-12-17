import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { AnalysisResult, PricePoint } from '../../models/analysis';
import { makePriceHistory, makeResult, makeSavedPrice } from '../../testing/fixtures';
import { storeSession, TEST_API, testEnvironment } from '../../testing/test-env';
import { PriceChart } from './price-chart';
import { fromSaved, pickView, PriceSection } from './price-section';

/** jsdom has no canvas: a stand-in that shows what it was given. */
@Component({
  selector: 'hth-price-chart',
  template: '{{ points().length }} days charted, usual {{ typical() }}',
})
class FakePriceChart {
  readonly points = input.required<readonly PricePoint[]>();
  readonly typical = input<number | null>(null);
  readonly lowest = input<{ readonly price: number; readonly date: string } | null>(null);
}

const PRODUCT_URL = makeResult().product.url ?? '';
const historyUrl = (req: { url: string; params: { get(k: string): string | null } }) =>
  req.url === `${TEST_API}/products/price-history` && req.params.get('url') === PRODUCT_URL;

describe('PriceSection', () => {
  let fixture: ComponentFixture<PriceSection>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(
    result: AnalysisResult = makeResult({ price: makeSavedPrice() }),
    useApi = true,
  ) {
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
    TestBed.overrideComponent(PriceSection, {
      remove: { imports: [PriceChart] },
      add: { imports: [FakePriceChart] },
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PriceSection);
    fixture.componentRef.setInput('result', result);
    fixture.componentRef.setInput('checkedAt', new Date('2026-12-11T09:30:00Z'));
    fixture.componentRef.setInput('useApi', useApi);
    el = fixture.nativeElement as HTMLElement;
    // Not whenStable(): it would wait for the price request, which the test answers.
    TestBed.tick();
  }

  async function answer(body: object, status = 200): Promise<void> {
    TestBed.tick(); // let the resource send its request
    const req = backend.expectOne(historyUrl);
    expect(req.request.headers.get('Authorization')).toContain('Bearer ');
    req.flush(body, status === 200 ? {} : { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  afterEach(() => backend.verify());

  it('uses only the saved prices when the API is off (demo)', async () => {
    await open(makeResult({ price: makeSavedPrice() }), false);
    TestBed.tick();
    await fixture.whenStable();
    backend.expectNone(historyUrl);
    expect(el.textContent).toContain('Showing the prices saved with this check on 11 Dec 2026.');
  });

  it('asks for the history by product URL and shows the judgement', async () => {
    await open();
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    await answer(makePriceHistory());

    expect(el.querySelector('.big')?.textContent).toBe('₹949');
    expect(el.querySelector('.advice')?.classList).toContain('good');
    expect(el.querySelector('.advice')?.textContent).toContain('Lowest price HTH has seen');
    const stats = el.querySelector('.stats')?.textContent ?? '';
    expect(stats).toContain('Usual price');
    expect(stats).toContain('₹1,049');
    expect(stats).toContain('₹949 on 16 Dec');
    expect(stats).toContain('4 days since 20 Nov');
    expect(el.querySelector('hth-price-chart')?.textContent).toContain(
      '4 days charted, usual 1049',
    );
    expect(el.textContent).not.toContain('saved with this check');
  });

  it('says it is still learning when HTH has no prices yet', async () => {
    await open(makeResult({ price: null }));
    await answer(
      makePriceHistory({
        status: 'unknown',
        advice: null,
        headline: "HTH hasn't seen a price for this product yet",
        detail: '',
        latest: null,
        typical: null,
        lowest: null,
        highest: null,
        days_seen: 0,
        since: null,
        history: [],
      }),
    );
    expect(el.textContent).toContain('Still learning the price');
    expect(el.querySelector('hth-price-chart')).toBeNull();
    expect(el.querySelector('.big')).toBeNull();
  });

  it('shows one day of prices without a chart', async () => {
    await open();
    await answer(
      makePriceHistory({
        status: 'collecting',
        advice: null,
        typical: null,
        days_seen: 1,
        history: [{ date: '2026-12-16', price: 949 }],
      }),
    );
    expect(el.querySelector('hth-price-chart')).toBeNull();
    expect(el.textContent).toContain('Still learning the price');
  });

  it('falls back to the prices saved with the check when the live ones fail', async () => {
    await open();
    await answer({ detail: 'Database is asleep' }, 503);

    expect(el.querySelector('.big')?.textContent).toBe('₹999');
    expect(el.textContent).toContain('when you checked');
    const note = el.querySelector('.from-saved')?.textContent ?? '';
    expect(note).toContain('Showing the prices saved with this check on 11 Dec 2026.');
    expect(note).toContain('Database is asleep');
    expect(el.querySelector('hth-price-chart')?.textContent).toContain('2 days charted');

    el.querySelector<HTMLButtonElement>('.from-saved button')?.click();
    await answer(makePriceHistory());
    expect(el.querySelector('.big')?.textContent).toBe('₹949');
  });

  it('does not call the API for a product without a link', async () => {
    const result = makeResult({ price: makeSavedPrice() });
    await open({ ...result, product: { ...result.product, url: 'javascript:alert(1)' } });
    await fixture.whenStable();
    backend.expectNone(() => true);
    expect(el.querySelector('.big')?.textContent).toBe('₹999');
  });
});

describe('pickView', () => {
  const saved = fromSaved(makeResult({ price: makeSavedPrice() }));

  it('prefers the live history', () => {
    expect(pickView(makePriceHistory(), saved)?.source).toBe('live');
  });

  it('keeps the saved prices when the live history knows nothing', () => {
    const empty = makePriceHistory({ days_seen: 0, history: [], latest: null });
    expect(pickView(empty, saved)?.source).toBe('saved');
    expect(pickView(empty, null)?.source).toBe('live');
  });

  it('uses the saved prices when there is no live answer', () => {
    expect(pickView(undefined, saved)?.source).toBe('saved');
    expect(pickView(undefined, null)).toBeNull();
  });

  it('copes with checks saved before price checks existed', () => {
    expect(fromSaved(makeResult({ price: undefined }))).toBeNull();
  });
});
