import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../core/auth.service';
import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { sampleChecks } from '../../testing/fixtures';
import { storeSession, TEST_API, testEnvironment } from '../../testing/test-env';
import { ChecksStore } from './checks-store';

describe('ChecksStore', () => {
  let store: ChecksStore;
  let backend: HttpTestingController;

  beforeEach(() => {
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
    store = TestBed.inject(ChecksStore);
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => backend.verify());

  it('loads the checks once and shares them', () => {
    store.load();
    expect(store.status()).toBe('loading');
    store.load(); // already loading: no second request
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());

    expect(store.status()).toBe('ready');
    expect(store.checks().length).toBe(3);
    store.load(); // already loaded: still no request
    backend.expectNone(`${TEST_API}/me/checks`);
    expect(store.find('myntra:1753418')?.title).toBe('Roadster Women Solid T-shirt');
  });

  it('keeps the error message and can try again', () => {
    store.load();
    backend.expectOne(`${TEST_API}/me/checks`).flush(null, { status: 0, statusText: '' });
    expect(store.status()).toBe('error');
    expect(store.error()).toContain("Couldn't reach HTH");

    store.load(true);
    backend.expectOne(`${TEST_API}/me/checks`).flush([]);
    expect(store.status()).toBe('ready');
  });

  it('removes a check only after the server deleted it', async () => {
    store.load();
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());

    const done = firstValueFrom(store.remove('myntra:1753418'));
    expect(store.checks().length).toBe(3);
    const req = backend.expectOne(`${TEST_API}/me/checks/myntra%3A1753418`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: true });
    await done;
    expect(store.checks().map((c) => c.key)).not.toContain('myntra:1753418');
  });

  it('keeps the check when the delete fails', async () => {
    store.load();
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());
    const done = firstValueFrom(store.remove('myntra:1753418'));
    backend
      .expectOne(`${TEST_API}/me/checks/myntra%3A1753418`)
      .flush({ detail: 'Server error' }, { status: 500, statusText: 'Error' });
    await expect(done).rejects.toBeTruthy();
    expect(store.checks().length).toBe(3);
  });

  it('forgets everything when the user signs out', () => {
    store.load();
    backend.expectOne(`${TEST_API}/me/checks`).flush(sampleChecks());
    TestBed.inject(AuthService).signOut();
    TestBed.tick(); // let the store's effect see the change

    expect(store.checks()).toEqual([]);
    expect(store.status()).toBe('idle');
  });
});
