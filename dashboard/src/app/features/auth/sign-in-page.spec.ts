import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { ALICE, TEST_API, testEnvironment } from '../../testing/test-env';
import { SignInPage } from './sign-in-page';

describe('SignInPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  async function open(url = '/signin'): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'signin', component: SignInPage },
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
    harness = await RouterTestingHarness.create(url);
    return harness.routeNativeElement as HTMLElement;
  }

  function type(el: HTMLElement, name: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`input[formcontrolname="${name}"]`);
    if (!input) throw new Error(`no ${name} field`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(el: HTMLElement): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => backend.verify());

  it('offers the demo to visitors without an account', async () => {
    const el = await open();
    const demo = el.querySelector<HTMLAnchorElement>('a.demo-link');
    expect(demo?.textContent).toContain('Try the demo');
    expect(demo?.getAttribute('href')).toBe('/demo');
  });

  it('does not call the server while the form is invalid', async () => {
    const el = await open();
    type(el, 'email', 'not-an-email');
    await submit(el);
    backend.expectNone(`${TEST_API}/auth/login`);
    expect(el.textContent).toContain('Please enter a valid email address');
    expect(el.textContent).toContain('Please enter your password');
  });

  it('signs in and goes to the page it came from', async () => {
    const el = await open('/signin?returnUrl=%2Fwatchlist');
    type(el, 'email', 'alice@example.com');
    type(el, 'password', 'secret-password');
    await submit(el);

    backend.expectOne(`${TEST_API}/auth/login`).flush({ token: 't', user: ALICE });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/watchlist');
  });

  it('ignores a returnUrl that points to another site', async () => {
    const el = await open('/signin?returnUrl=https%3A%2F%2Fevil.example');
    type(el, 'email', 'alice@example.com');
    type(el, 'password', 'secret-password');
    await submit(el);
    backend.expectOne(`${TEST_API}/auth/login`).flush({ token: 't', user: ALICE });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/checks');
  });

  it("shows the server's message when the password is wrong", async () => {
    const el = await open();
    type(el, 'email', 'alice@example.com');
    type(el, 'password', 'wrong-password');
    await submit(el);
    backend
      .expectOne(`${TEST_API}/auth/login`)
      .flush({ detail: 'Email or password is wrong' }, { status: 401, statusText: 'Unauthorized' });
    await harness.fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Email or password is wrong');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });

  it('explains why you were signed out', async () => {
    const el = await open('/signin?expired=1');
    expect(el.textContent).toContain('Your session ended. Please sign in again.');
  });
});
