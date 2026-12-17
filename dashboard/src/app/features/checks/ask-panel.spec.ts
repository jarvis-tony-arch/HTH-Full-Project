import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { apiErrorInterceptor, authInterceptor } from '../../core/interceptors';
import { AnalysisResult } from '../../models/analysis';
import { makeAnswer, makeResult } from '../../testing/fixtures';
import { TEST_API, testEnvironment } from '../../testing/test-env';
import { AskPanel, askStarters, shareTone } from './ask-panel';

const CORPUS = [
  { t: 'Battery lasts all week', r: 5, p: 'flipkart', w: 1 },
  { t: 'Battery drains fast', r: 2, p: 'flipkart', w: 1 },
];

describe('AskPanel', () => {
  let fixture: ComponentFixture<AskPanel>;
  let backend: HttpTestingController;
  let el: HTMLElement;

  async function open(
    result: AnalysisResult = makeResult({
      corpus: CORPUS,
      category: { key: 'audio', label: 'Earbuds' },
    }),
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        testEnvironment,
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AskPanel);
    fixture.componentRef.setInput('result', result);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function ask(text: string): Promise<void> {
    const input = el.querySelector<HTMLInputElement>('input');
    if (!input) throw new Error('no input');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    const submit = new Event('submit', { cancelable: true });
    el.querySelector('form')?.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true); // no page reload
    await fixture.whenStable();
  }

  afterEach(() => backend.verify());

  it('asks about the saved reviews and shows counts, figures and quotes', async () => {
    await open();
    await ask('  How is the battery?  ');
    expect(el.textContent).toContain('Reading 2 reviews');

    const req = backend.expectOne(`${TEST_API}/ask-reviews`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      question: 'How is the battery?',
      corpus: CORPUS,
      category: 'audio',
    });
    req.flush(makeAnswer());
    await fixture.whenStable();

    expect(el.querySelector('h3')?.textContent).toContain('Mostly happy');
    expect(el.querySelector('h3')?.classList).toContain('good');
    expect(el.textContent).toContain('18 of 74 reviews mention it');
    expect(el.textContent).toContain('Buyers mention 30 to 40 hours');
    expect(el.querySelector('.split')?.getAttribute('aria-label')).toBe(
      '78% of the buyers who mention it are happy',
    );
    const quotes = Array.from(el.querySelectorAll('blockquote')).map((b) => b.className);
    expect(quotes).toEqual(['good', 'bad']);
    expect(el.textContent).not.toContain('Buyers do talk about');
  });

  it('is honest when too few buyers mention it', async () => {
    await open();
    await ask('Does it fit small ears?');
    backend.expectOne(`${TEST_API}/ask-reviews`).flush(
      makeAnswer({
        status: 'few',
        headline: 'Too few buyers mention this',
        answer: 'Only 2 of 74 reviews mention it, too few to say what most buyers think.',
        positive_share: null,
        figures: null,
        quotes: { all: [{ text: 'Fits my small ears', rating: 4, platform: 'flipkart' }] },
      }),
    );
    await fixture.whenStable();
    expect(el.querySelector('h3')?.textContent).toContain('Too few buyers mention this');
    expect(el.querySelector('h3 mat-icon')?.textContent).toBe('forum');
    expect(el.querySelector('.split')).toBeNull();
    expect(el.textContent).toContain('What they wrote');
    expect(el.textContent).toContain('Buyers do talk about: Sound quality, Charging');
  });

  it("is honest when buyers don't talk about it", async () => {
    await open();
    await ask('Is it waterproof?');
    backend.expectOne(`${TEST_API}/ask-reviews`).flush(
      makeAnswer({
        status: 'none',
        headline: "Buyers don't talk about this",
        answer: 'None of the 74 reviews mention it.',
        positive_share: null,
        figures: null,
        quotes: {},
      }),
    );
    await fixture.whenStable();
    expect(el.querySelector('h3')?.textContent).toContain("Buyers don't talk about this");
    expect(el.querySelectorAll('blockquote').length).toBe(0);
  });

  it('starter questions ask straight away', async () => {
    await open(
      makeResult({
        corpus: CORPUS,
        details: [
          {
            key: 'battery',
            label: 'Battery',
            mentions: 18,
            positive: 14,
            negative: 4,
            positive_share: 0.78,
            quotes: { positive: [], negative: [] },
          },
        ],
      }),
    );
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>('.chips button'));
    // Most-mentioned first: quality (20 mentions), then battery (18).
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'How is the quality?',
      'How is the battery?',
    ]);
    const chip = chips[1];
    chip?.click();
    await fixture.whenStable();
    expect(backend.expectOne(`${TEST_API}/ask-reviews`).request.body.question).toBe(
      'How is the battery?',
    );
  });

  it('does not complain when the keyboard just moves past the empty field', async () => {
    await open();
    const input = el.querySelector('input');
    input?.dispatchEvent(new Event('focus'));
    input?.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(el.textContent).not.toContain('Type a question first');
  });

  it('does not send an empty question', async () => {
    await open();
    await ask('   ');
    backend.expectNone(`${TEST_API}/ask-reviews`);
    expect(el.textContent).toContain('Type a question first');
  });

  it('shows the error and can try again', async () => {
    await open();
    await ask('How is the battery?');
    backend.expectOne(`${TEST_API}/ask-reviews`).flush(null, { status: 0, statusText: '' });
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Couldn't reach HTH");

    el.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    await fixture.whenStable();
    backend.expectOne(`${TEST_API}/ask-reviews`).flush(makeAnswer());
    await fixture.whenStable();
    expect(el.querySelector('h3')?.textContent).toContain('Mostly happy');
  });

  it('a newer question replaces an older one still waiting', async () => {
    await open();
    await ask('How is the battery?');
    await ask('How is the sound?');
    const [first, second] = backend.match(`${TEST_API}/ask-reviews`);
    expect(first.cancelled).toBe(true);
    second.flush(makeAnswer({ question: 'How is the sound?', headline: 'Sound is loved' }));
    await fixture.whenStable();
    expect(el.querySelector('h3')?.textContent).toContain('Sound is loved');
  });

  it('explains when the check has no saved reviews', async () => {
    await open(makeResult({ corpus: [] }));
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('saved without its reviews');
  });
});

describe('askStarters and shareTone', () => {
  it('builds up to four questions from the most-mentioned topics', () => {
    const starters = askStarters(makeResult());
    expect(starters).toEqual(['How is the quality?']);
  });

  it('colours answers like the app', () => {
    expect(shareTone(0.8)).toBe('good');
    expect(shareTone(0.5)).toBe('caution');
    expect(shareTone(0.2)).toBe('bad');
    expect(shareTone(null)).toBe('neutral');
  });
});
