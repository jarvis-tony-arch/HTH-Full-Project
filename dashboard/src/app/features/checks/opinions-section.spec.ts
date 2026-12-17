import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { AnalysisResult } from '../../models/analysis';
import { OpinionsResponse } from '../../models/ask';
import { makeResult } from '../../testing/fixtures';
import { TEST_API, testEnvironment } from '../../testing/test-env';
import { OpinionsSection, toCards } from './opinions-section';

const SAVED = makeResult({
  cross_platform: {
    independent: {
      available: true,
      text: 'Independent opinions mostly agree with shop reviews',
      sources: [
        {
          source: 'youtube',
          label: 'YouTube',
          status: 'ok',
          items: [
            {
              title: 'boAt Airdopes 141 review',
              url: 'https://www.youtube.com/watch?v=abc',
              channel: 'Tech Guru',
            },
          ],
        },
      ],
    },
  },
});

describe('OpinionsSection', () => {
  let fixture: ComponentFixture<OpinionsSection>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(result: AnalysisResult = SAVED) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OpinionsSection);
    fixture.componentRef.setInput('result', result);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function refresh(
    answer: OpinionsResponse | { status: number; detail: string },
  ): Promise<void> {
    el.querySelector<HTMLButtonElement>('button.refresh')?.click();
    await fixture.whenStable();
    const q = backend.expectOne(`${TEST_API}/search-query`);
    expect(q.request.body).toEqual({
      title: 'boAt Airdopes 141 Gen 2',
      brand: 'boAt',
      platform: 'flipkart',
    });
    q.flush({ query: 'boat airdopes 141 gen 2' });
    await fixture.whenStable();
    const o = backend.expectOne(`${TEST_API}/independent-opinions`);
    expect(o.request.body).toEqual({ query: 'boat airdopes 141 gen 2' });
    if ('status' in answer)
      o.flush({ detail: answer.detail }, { status: answer.status, statusText: 'Error' });
    else o.flush(answer);
    await fixture.whenStable();
  }

  afterEach(() => backend.verify());

  it('shows the videos saved with the check without calling YouTube', async () => {
    await open();
    backend.expectNone(() => true);
    expect(el.textContent).toContain('Independent opinions mostly agree with shop reviews');
    const link = el.querySelector<HTMLAnchorElement>('.videos a');
    expect(link?.textContent).toContain('boAt Airdopes 141 review');
    expect(link?.textContent).toContain('Tech Guru');
    expect(link?.rel).toBe('noopener noreferrer');
    expect(link?.target).toBe('_blank');
  });

  it('looks for newer videos on request', async () => {
    await open();
    await refresh({
      query: 'boat airdopes 141 gen 2',
      youtube: {
        configured: true,
        items: [
          {
            source: 'youtube',
            title: 'Airdopes 141 after 6 months',
            text: '',
            channel: 'Daily Tech',
            published: '2026-11-02T10:00:00Z',
            url: 'https://www.youtube.com/watch?v=new',
            comments: [],
          },
        ],
      },
    });
    expect(el.textContent).toContain('Latest from YouTube for “boat airdopes 141 gen 2”');
    expect(el.querySelector('.videos a')?.textContent).toContain('Airdopes 141 after 6 months');
    expect(el.querySelector('.videos a')?.textContent).toContain('2 Nov 2026');
  });

  it("says so when YouTube isn't set up on the server", async () => {
    await open();
    await refresh({ query: 'boat airdopes 141 gen 2', youtube: { configured: false, items: [] } });
    expect(el.textContent).toContain("YouTube isn't connected on this HTH server");
    // The videos saved with the check stay.
    expect(el.querySelector('.videos a')?.textContent).toContain('boAt Airdopes 141 review');
  });

  it('reports a YouTube error and an empty result', async () => {
    await open();
    await refresh({
      query: 'q',
      youtube: { configured: true, items: [], error: 'quota exceeded' },
    });
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('quota exceeded');
    await refresh({ query: 'q', youtube: { configured: true, items: [] } });
    expect(el.textContent).toContain('Nothing new found on YouTube for “q”.');
  });

  it('shows a failed request and keeps the saved videos', async () => {
    await open();
    await refresh({ status: 503, detail: 'Server is busy' });
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Server is busy');
    expect(el.querySelector('.videos a')?.textContent).toContain('boAt Airdopes 141 review');
  });

  it('has no live search when refresh is off (demo)', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), testEnvironment],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OpinionsSection);
    fixture.componentRef.setInput('result', SAVED);
    fixture.componentRef.setInput('allowRefresh', false);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('button.refresh')).toBeNull();
    expect(el.querySelector('.videos a')?.textContent).toContain('boAt Airdopes 141 review');
  });

  it('explains checks where YouTube was not checked', async () => {
    await open(makeResult());
    expect(el.textContent).toContain("YouTube wasn't checked for this product.");
  });
});

describe('toCards', () => {
  it('drops videos without a safe link', () => {
    const cards = toCards([
      { title: 'ok', url: 'https://www.youtube.com/watch?v=1' },
      { title: 'bad', url: 'javascript:alert(1)' },
    ]);
    expect(cards.map((c) => c.title)).toEqual(['ok']);
  });
});
