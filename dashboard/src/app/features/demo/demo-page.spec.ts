import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { SavedCheck } from '../../models/analysis';
import { makeResult } from '../../testing/fixtures';
import { storeSession, testEnvironment } from '../../testing/test-env';
import { CheckView } from '../checks/check-view';
import { DEMO_RESULT_URL, DemoPage, demoCheck } from './demo-page';

/** Records what the real view would be given. */
@Component({ selector: 'hth-check-view', template: '{{ check().title }} · demo={{ demo() }}' })
class FakeCheckView {
  readonly check = input.required<SavedCheck>();
  readonly demo = input(false);
}

describe('DemoPage', () => {
  let fixture: ComponentFixture<DemoPage>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  function open(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
      ],
    });
    TestBed.overrideComponent(DemoPage, {
      remove: { imports: [CheckView] },
      add: { imports: [FakeCheckView] },
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DemoPage);
    el = fixture.nativeElement as HTMLElement;
    TestBed.tick();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => backend.verify());

  it('loads the bundled demo result, labelled as a demo, with no account', async () => {
    open();
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    const req = backend.expectOne(DEMO_RESULT_URL);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(makeResult());
    await fixture.whenStable();

    expect(el.querySelector('.tag')?.textContent?.trim()).toBe('Demo');
    expect(el.querySelector('.banner')?.textContent).toContain('made from 74 reviews');
    expect(el.querySelector('hth-check-view')?.textContent).toContain('demo=true');
    const links = [...el.querySelectorAll('.banner a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/signup', '/signin']);
  });

  it('points signed-in users back to their checks', async () => {
    storeSession();
    open();
    backend.expectOne(DEMO_RESULT_URL).flush(makeResult());
    await fixture.whenStable();
    const links = [...el.querySelectorAll('.banner a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/checks']);
  });

  it('offers a retry when the demo file fails to load', async () => {
    open();
    backend.expectOne(DEMO_RESULT_URL).flush('', { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el.textContent).toContain("Couldn't load the demo");

    el.querySelector<HTMLButtonElement>('hth-state-panel button')?.click();
    TestBed.tick();
    backend.expectOne(DEMO_RESULT_URL).flush(makeResult());
    await fixture.whenStable();
    expect(el.querySelector('hth-check-view')).not.toBeNull();
  });

  it('builds a saved-check shape from the result', () => {
    const c = demoCheck(makeResult());
    expect(c.demo).toBe(true);
    expect(c.platform).toBe('flipkart');
    expect(c.checked_at).toBe('');
  });
});
