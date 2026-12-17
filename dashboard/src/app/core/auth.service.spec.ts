import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ALICE, SESSION_KEY, storeSession, TEST_API, testEnvironment } from '../testing/test-env';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let http: HttpTestingController;

  function setup(): AuthService {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), testEnvironment],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('starts signed out when nothing is stored', () => {
    const auth = setup();
    expect(auth.isSignedIn()).toBe(false);
    expect(auth.user()).toBeNull();
    expect(auth.token()).toBeNull();
  });

  it('signs in: posts the trimmed email, then keeps the token and user', async () => {
    const auth = setup();
    const done = firstValueFrom(auth.signIn({ email: '  alice@example.com ', password: 'pw' }));

    const req = http.expectOne(`${TEST_API}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'alice@example.com', password: 'pw' });
    req.flush({ token: 'tok-1', user: ALICE });

    expect(await done).toEqual(ALICE);
    expect(auth.isSignedIn()).toBe(true);
    expect(auth.user()).toEqual(ALICE);
    expect(auth.token()).toBe('tok-1');
    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}')).toEqual({
      token: 'tok-1',
      user: ALICE,
    });
  });

  it('signs up with the trimmed name and email', async () => {
    const auth = setup();
    const done = firstValueFrom(
      auth.signUp({ name: ' Alice ', email: 'alice@example.com ', password: 'longpassword' }),
    );
    const req = http.expectOne(`${TEST_API}/auth/signup`);
    expect(req.request.body).toEqual({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'longpassword',
    });
    req.flush({ token: 'tok-2', user: ALICE });
    await done;
    expect(auth.token()).toBe('tok-2');
  });

  it('stays signed out when sign-in fails', async () => {
    const auth = setup();
    const done = firstValueFrom(auth.signIn({ email: 'a@b.co', password: 'wrong' }));
    http
      .expectOne(`${TEST_API}/auth/login`)
      .flush({ detail: 'Email or password is wrong' }, { status: 401, statusText: 'Unauthorized' });
    await expect(done).rejects.toBeTruthy();
    expect(auth.isSignedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('restores the session after a page refresh', () => {
    storeSession('tok-saved');
    const auth = setup();
    expect(auth.isSignedIn()).toBe(true);
    expect(auth.user()).toEqual(ALICE);
    expect(auth.token()).toBe('tok-saved');
  });

  it('treats a damaged stored session as signed out', () => {
    localStorage.setItem(SESSION_KEY, '{"token": 42}');
    expect(setup().isSignedIn()).toBe(false);
  });

  it('signs out: forgets the token in memory and in storage', () => {
    storeSession();
    const auth = setup();
    auth.signOut();
    expect(auth.isSignedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('refreshUser updates the stored name', async () => {
    storeSession('tok-1');
    const auth = setup();
    const done = firstValueFrom(auth.refreshUser());
    http.expectOne(`${TEST_API}/auth/me`).flush({ ...ALICE, name: 'Alice S' });
    await done;
    expect(auth.user()?.name).toBe('Alice S');
    expect(auth.token()).toBe('tok-1');
  });
});
