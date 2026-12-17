import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { catchError, map, of, Subject, switchMap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { ReviewsApi } from '../../core/reviews-api';
import { AnalysisResult, Quote } from '../../models/analysis';
import { AskResponse } from '../../models/ask';
import { percent, shopName } from '../../shared/format';
import { notBlank } from '../auth/validators';

export const QUESTION_MAX = 200;

/** Up to four "How is the …?" questions about topics buyers mention (web-shared/core.js askStarters). */
export function askStarters(r: Pick<AnalysisResult, 'aspects' | 'details'>): string[] {
  const rows = [...(r.details ?? []), ...Object.values(r.aspects ?? {})].sort(
    (a, b) => (b.mentions || 0) - (a.mentions || 0),
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of rows) {
    const label = (row.label || '').toLowerCase();
    if (!label || (row.mentions || 0) < 3 || seen.has(label)) continue;
    seen.add(label);
    out.push(`How is the ${label}?`);
    if (out.length === 4) break;
  }
  return out;
}

/** Same colours as the app: mostly happy green, split amber, mostly unhappy red. */
export function shareTone(share: number | null): 'good' | 'caution' | 'bad' | 'neutral' {
  if (share === null) return 'neutral';
  return share >= 0.6 ? 'good' : share > 0.4 ? 'caution' : 'bad';
}

type AskState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'asking'; readonly question: string }
  | { readonly kind: 'answered'; readonly answer: AskResponse }
  | { readonly kind: 'failed'; readonly question: string; readonly message: string };

/**
 * "Ask about this product": answers come only from the reviews saved with
 * the check (counts and buyers' own words), including the honest "too few
 * buyers mention this" and "buyers don't talk about this".
 */
@Component({
  selector: 'hth-ask-panel',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ask-panel.html',
  styleUrl: './ask-panel.scss',
})
export class AskPanel {
  readonly result = input.required<AnalysisResult>();

  private readonly api = inject(ReviewsApi);

  protected readonly maxLength = QUESTION_MAX;
  protected readonly question = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, notBlank, Validators.maxLength(QUESTION_MAX)],
  });
  protected readonly corpusSize = computed(() => this.result().corpus?.length ?? 0);
  protected readonly starters = computed(() => askStarters(this.result()));
  protected readonly state = signal<AskState>({ kind: 'idle' });
  protected readonly answer = computed(() => {
    const s = this.state();
    return s.kind === 'answered' ? s.answer : null;
  });
  protected readonly failure = computed(() => {
    const s = this.state();
    return s.kind === 'failed' ? s : null;
  });
  protected readonly tone = computed(() => shareTone(this.answer()?.positive_share ?? null));
  protected readonly extraLines = computed(() => {
    const a = this.answer();
    return a ? [a.figures?.text, a.sizing?.text, a.note].filter((l): l is string => !!l) : [];
  });
  protected readonly quoteBlocks = computed(() => {
    const q = this.answer()?.quotes ?? {};
    return [
      { title: 'Praise', tone: 'good', quotes: q.positive ?? [] },
      { title: 'Complaints', tone: 'bad', quotes: q.negative ?? [] },
      { title: 'What they wrote', tone: 'neutral', quotes: q.all ?? [] },
    ].filter((b) => b.quotes.length > 0) satisfies { quotes: readonly Quote[] }[];
  });
  protected readonly percent = percent;
  protected readonly shop = shopName;

  /**
   * Each question goes into a stream. switchMap cancels the request for an
   * older question when a newer one is asked, so a slow answer can never
   * replace a newer one.
   */
  private readonly questions = new Subject<string>();

  constructor() {
    this.questions
      .pipe(
        switchMap((question) => {
          this.state.set({ kind: 'asking', question });
          const r = this.result();
          return this.api
            .ask({ question, corpus: r.corpus ?? [], category: r.category?.key ?? 'general' })
            .pipe(
              map((answer): AskState => ({ kind: 'answered', answer })),
              catchError((err: unknown) =>
                of<AskState>({
                  kind: 'failed',
                  question,
                  message: err instanceof ApiError ? err.message : "Couldn't get an answer.",
                }),
              ),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((s) => this.state.set(s));
  }

  /** A plain <form>: stop the browser's own submit (a page reload) and ask instead. */
  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.submit();
  }

  /**
   * Show "Type a question first" only once someone tries to ask, or after
   * typing: not just because the keyboard moved past an empty field.
   */
  private submitted = false;
  protected readonly showErrors: ErrorStateMatcher = {
    isErrorState: (control) => !!control?.invalid && (control.dirty || this.submitted),
  };

  protected submit(): void {
    if (this.question.invalid) {
      this.submitted = true;
      this.question.markAsTouched();
      return;
    }
    this.questions.next(this.question.value.trim());
  }

  protected askStarter(text: string): void {
    this.question.setValue(text);
    this.submit();
  }

  protected retry(question: string): void {
    this.questions.next(question);
  }
}
