import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { switchMap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { ReviewsApi } from '../../core/reviews-api';
import { AnalysisResult } from '../../models/analysis';
import { OpinionsResponse } from '../../models/ask';
import { safeExternalUrl } from '../../shared/format';

export interface VideoCard {
  readonly title: string;
  readonly channel: string;
  readonly published: string | null;
  readonly url: string;
}

type LiveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'done'; readonly data: OpinionsResponse }
  | { readonly kind: 'failed'; readonly message: string };

/** Only videos with a safe http(s) link are shown. */
export function toCards(
  items: readonly { title?: string; channel?: string; published?: string; url: string }[],
): VideoCard[] {
  return items.flatMap((i) => {
    const url = safeExternalUrl(i.url);
    return url
      ? [
          {
            title: i.title || 'Untitled video',
            channel: i.channel ?? '',
            published: i.published || null,
            url,
          },
        ]
      : [];
  });
}

/**
 * "Independent opinions" from YouTube, kept apart from shop reviews.
 * First the videos saved with the check (no API quota used), then on request
 * a fresh search through the backend's official YouTube API.
 */
@Component({
  selector: 'hth-opinions-section',
  imports: [DatePipe, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opinions-section.html',
  styleUrl: './opinions-section.scss',
})
export class OpinionsSection {
  readonly result = input.required<AnalysisResult>();
  /** false (demo): no live YouTube search, which spends the server's API quota. */
  readonly allowRefresh = input(true);

  private readonly api = inject(ReviewsApi);
  private readonly destroyRef = inject(DestroyRef);

  private readonly independent = computed(() => this.result().cross_platform?.independent);
  private readonly youtube = computed(() =>
    (this.independent()?.sources ?? []).find((s) => s.source === 'youtube'),
  );
  protected readonly summary = computed(() => this.independent()?.text ?? '');
  protected readonly savedStatus = computed(() => this.youtube()?.status ?? 'not_checked');
  protected readonly savedVideos = computed(() => toCards(this.youtube()?.items ?? []));

  protected readonly live = signal<LiveState>({ kind: 'idle' });
  protected readonly liveData = computed(() => {
    const s = this.live();
    return s.kind === 'done' ? s.data : null;
  });
  protected readonly liveVideos = computed(() => toCards(this.liveData()?.youtube.items ?? []));
  protected readonly liveError = computed(() => {
    const s = this.live();
    return s.kind === 'failed' ? s.message : null;
  });

  /** Asks the server for the search words first, so the rules for them live in one place. */
  protected refresh(): void {
    this.live.set({ kind: 'loading' });
    this.api
      .searchQuery(this.result().product)
      .pipe(
        switchMap((query) => this.api.opinions(query)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (data) => this.live.set({ kind: 'done', data }),
        error: (err: unknown) =>
          this.live.set({
            kind: 'failed',
            message: err instanceof ApiError ? err.message : "Couldn't reach YouTube.",
          }),
      });
  }
}
