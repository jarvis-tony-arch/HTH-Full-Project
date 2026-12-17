import { Location } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { storeSession, TEST_API, testEnvironment } from '../testing/test-env';
import { ApiError } from './api-error';
import { AuthService } from './auth.service';
import {
  apiErrorInterceptor,
  authInterceptor,
  serverStatusInterceptor,
  SLOW_REQUEST_MS,
} from './interceptors';
import { ServerStatus } from './server-status.service';

describe('HTTP interceptors', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([serverStatusInterceptor, apiErrorInterceptor, authInterceptor]),
        ),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  describe('auth', () => {
    it('adds the Bearer token to API calls when signed in', () => {
      storeSession('tok-9');
      setup();
      http.get(`${TEST_API}/me/checks`).subscribe();
      const req = backend.expectOne(`${TEST_API}/me/checks`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok-9');
      req.flush([]);
    });

    it('sends no token when signed out', () => {
      setup();
      http.post(`${TEST_API}/ask-reviews`, {}).subscribe();
      const req = backend.expectOne(`${TEST_API}/ask-reviews`);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    });

    it('never sends the token to another site', () => {
      storeSession('tok-9');
      setup();
      http.get('https://api.test.evil.example/steal').subscribe();
      const req = backend.expectOne('https://api.test.evil.example/steal');
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    });

    it('on a 401 with a token: signs out and goes to sign-in, remembering the page', async () => {
      storeSession('expired-token');
      setup();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      vi.spyOn(TestBed.inject(Location), 'path').mockReturnValue('/watchlist');

      const done = firstValueFrom(http.get(`${TEST_API}/me/watch`));
      backend
        .expectOne(`${TEST_API}/me/watch`)
        .flush({ detail: 'Please sign in again' }, { status: 401, statusText: 'Unauthorized' });

      await expect(done).rejects.toEqual(new ApiError('Please sign in again', 401));
      expect(TestBed.inject(AuthService).isSignedIn()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(['/signin'], {
        queryParams: { returnUrl: '/watchlist', expired: 1 },
      });
    });

    it('a 401 from the sign-in form (no token) is just a wrong password: no redirect', async () => {
      setup();
      const navigate = vi.spyOn(router, 'navigate');
      const done = firstValueFrom(http.post(`${TEST_API}/auth/login`, {}));
      backend
        .expectOne(`${TEST_API}/auth/login`)
        .flush(
          { detail: 'Email or password is wrong' },
          { status: 401, statusText: 'Unauthorized' },
        );
      await expect(done).rejects.toEqual(new ApiError('Email or password is wrong', 401));
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('server waking up', () => {
    it('flags a slow API call and clears the flag when it answers', () => {
      vi.useFakeTimers();
      setup();
      const status = TestBed.inject(ServerStatus);
      http.get(`${TEST_API}/health`).subscribe();
      const req = backend.expectOne(`${TEST_API}/health`);

      vi.advanceTimersByTime(SLOW_REQUEST_MS - 1);
      expect(status.waking()).toBe(false);
      vi.advanceTimersByTime(1);
      expect(status.waking()).toBe(true);

      req.flush({ status: 'ok' });
      expect(status.waking()).toBe(false);
    });

    it('never flags a fast call', () => {
      vi.useFakeTimers();
      setup();
      const status = TestBed.inject(ServerStatus);
      http.get(`${TEST_API}/health`).subscribe();
      backend.expectOne(`${TEST_API}/health`).flush({});
      vi.advanceTimersByTime(SLOW_REQUEST_MS * 2);
      expect(status.waking()).toBe(false);
    });
  });
});
