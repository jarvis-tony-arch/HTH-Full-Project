import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { ALICE, TEST_API, testEnvironment } from '../../testing/test-env';
import { SignUpPage } from './sign-up-page';

describe('SignUpPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  async function open(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'signup', component: SignUpPage },
            { path: '**', children: [] },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        testEnvironment,
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/signup');
    return harness.routeNativeElement as HTMLElement;
  }

  function fill(el: HTMLElement, values: Record<string, string>): void {
    for (const [name, value] of Object.entries(values)) {
      const input = el.querySelector<HTMLInputElement>(`input[formcontrolname="${name}"]`);
      if (!input) throw new Error(`no ${name} field`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  }

  async function submit(el: HTMLElement): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => backend.verify());

  it("applies the backend's rules before sending anything", async () => {
    const el = await open();
    fill(el, { name: '   ', email: 'alice@example', password: 'short' });
    await submit(el);
    backend.expectNone(`${TEST_API}/auth/signup`);
    expect(el.textContent).toContain('Please enter your name');
    expect(el.textContent).toContain('Please enter a valid email address');
    expect(el.textContent).toContain('Password needs at least 8 characters');
  });

  it('rejects a name longer than 60 characters', async () => {
    const el = await open();
    fill(el, { name: 'x'.repeat(61), email: 'alice@example.com', password: 'longenough' });
    await submit(el);
    backend.expectNone(`${TEST_API}/auth/signup`);
    expect(el.textContent).toContain('Please use a shorter name');
  });

  it('creates the account and opens the checks', async () => {
    const el = await open();
    fill(el, { name: 'Alice', email: 'alice@example.com', password: 'longenough' });
    await submit(el);
    backend.expectOne(`${TEST_API}/auth/signup`).flush({ token: 't', user: ALICE });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/checks');
  });

  it('offers sign-in when the email already has an account', async () => {
    const el = await open();
    fill(el, { name: 'Alice', email: 'alice@example.com', password: 'longenough' });
    await submit(el);
    backend
      .expectOne(`${TEST_API}/auth/signup`)
      .flush(
        { detail: 'An account with this email already exists. Please sign in.' },
        { status: 409, statusText: 'Conflict' },
      );
    await harness.fixture.whenStable();
    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('already exists');
    expect(alert?.querySelector('a')?.getAttribute('href')).toBe('/signin');
  });
});
