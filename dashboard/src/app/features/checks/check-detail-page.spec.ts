import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { sampleChecks } from '../../testing/fixtures';
import { storeSession, TEST_API, testEnvironment } from '../../testing/test-env';
import { AspectChart, AspectRow } from './aspect-chart';
import { CheckDetailPage } from './check-detail-page';
import { CheckView } from './check-view';
import { PriceSection } from './price-section';
import { AskPanel } from './ask-panel';
import { OpinionsSection } from './opinions-section';

/** jsdom has no canvas, so the chart is replaced by a stand-in that lists its rows. */
@Component({ selector: 'hth-aspect-chart', template: '{{ rows().length }} topics charted' })
class FakeAspectChart {
  readonly rows = input.required<readonly AspectRow[]>();
}

/** The price section has its own tests (price-section.spec.ts). */
@Component({ selector: 'hth-price-section', template: 'price section' })
class FakePriceSection {
  readonly result = input.required<unknown>();
  readonly checkedAt = input<Date | null>(null);
  readonly useApi = input(true);
}

@Component({ selector: 'hth-ask-panel', template: 'ask panel' })
class FakeAskPanel {
  readonly result = input.required<unknown>();
}

@Component({ selector: 'hth-opinions-section', template: 'opinions' })
class FakeOpinionsSection {
  readonly result = input.required<unknown>();
  readonly allowRefresh = input(true);
}

describe('CheckDetailPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(key: string): Promise<void> {
    localStorage.clear();
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'checks/:key', component: CheckDetailPage },
            { path: 'checks', children: [] },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        testEnvironment,
        // No CSS animations in tests: the dialog closes at once.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    TestBed.overrideComponent(CheckView, {
      remove: { imports: [AspectChart, PriceSection, AskPanel, OpinionsSection] },
      add: { imports: [FakeAspectChart, FakePriceSection, FakeAskPanel, FakeOpinionsSection] },
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(`/checks/${encodeURIComponent(key)}`);
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());
    await harness.fixture.whenStable();
    el = harness.routeNativeElement as HTMLElement;
  }

  afterEach(() => {
    backend.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('shows the product, verdict, reasons and confidence', async () => {
    await open('flipkart:ACCHGG7NBBMK5GGJ');
    expect(el.querySelector('h1')?.textContent).toBe('boAt Airdopes 141 Gen 2');
    expect(el.querySelector('.meta')?.textContent).toContain('Flipkart');
    expect(el.querySelector('.meta')?.textContent).toContain('₹999');
    expect(el.querySelector('hth-verdict-badge')?.textContent).toContain('Good buy');
    expect(el.querySelector('.score')?.textContent?.replace(/\s/g, '')).toBe('72/100');
    expect(Array.from(el.querySelectorAll('.reasons li')).map((li) => li.textContent)).toEqual([
      'Rated 4.0★ by 7,232 buyers',
      '53% of reviews are one-line praise',
    ]);
    expect(el.textContent).toContain('Based on 74 reviews.');
    expect(el.textContent).toContain('Medium confidence:');
  });

  it('links out to the shop safely, in a new tab', async () => {
    await open('flipkart:ACCHGG7NBBMK5GGJ');
    const link = el.querySelector<HTMLAnchorElement>('a.open');
    expect(link?.href).toContain('https://www.flipkart.com/boat-airdopes-141-gen-2');
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toBe('noopener noreferrer');
  });

  it('charts the topics buyers talk about, with their quotes', async () => {
    await open('flipkart:ACCHGG7NBBMK5GGJ');
    expect(el.querySelector('hth-aspect-chart')?.textContent).toContain('1 topics charted');
    expect(el.querySelector('mat-expansion-panel-header')?.textContent).toContain('75% happy');
  });

  it('shows review trust as signs, not proof', async () => {
    await open('flipkart:ACCHGG7NBBMK5GGJ');
    const trust = el.querySelector('hth-trust-section');
    expect(trust?.textContent).toContain('Mostly genuine, with some warning signs');
    expect(trust?.textContent).toContain('53% of reviews show warning signs (26 of 49).');
    expect(trust?.textContent).toContain('One-line praise');
    expect(trust?.textContent).toContain('Signs, not proof: HTH never calls a single review fake.');
  });

  it("says so when the check isn't in the account", async () => {
    await open('amazon:B000000000');
    expect(el.textContent).toContain("This check isn't in your account");
  });

  it('deletes after confirmation and returns to the list', async () => {
    await open('myntra:1753418');
    el.querySelector<HTMLButtonElement>('button.delete')?.click();
    await harness.fixture.whenStable();

    const dialog = document.querySelector('mat-dialog-container');
    expect(dialog?.textContent).toContain('Delete this check?');
    const confirm = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent?.trim() === 'Delete',
    );
    confirm?.click();
    await harness.fixture.whenStable();

    backend.expectOne(`${TEST_API}/me/checks/myntra%3A1753418`).flush({ deleted: true });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/checks');
  });

  it('does nothing when the deletion is cancelled', async () => {
    await open('myntra:1753418');
    el.querySelector<HTMLButtonElement>('button.delete')?.click();
    await harness.fixture.whenStable();
    const cancel = Array.from(document.querySelectorAll('mat-dialog-container button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    ) as HTMLButtonElement | undefined;
    cancel?.click();
    await harness.fixture.whenStable();

    backend.expectNone(`${TEST_API}/me/checks/myntra%3A1753418`);
    expect(TestBed.inject(Router).url).toBe('/checks/myntra:1753418');
  });
});
