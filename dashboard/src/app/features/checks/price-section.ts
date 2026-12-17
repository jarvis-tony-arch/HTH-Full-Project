import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { ApiError } from '../../core/api-error';
import { APP_ENVIRONMENT } from '../../core/environment';
import { AnalysisResult, PricePoint, PriceStatus } from '../../models/analysis';
import { PriceHistory } from '../../models/price';
import { parseServerDate, rupees, safeExternalUrl, shopName } from '../../shared/format';
import { dayLabel, dayToMs, PriceChart } from './price-chart';

/** What the card shows, from the live history or from the copy saved with the check. */
export interface PriceView {
  readonly source: 'live' | 'saved';
  readonly status: PriceStatus;
  readonly advice: 'good_time' | 'fair' | 'wait' | null;
  readonly headline: string;
  readonly detail: string;
  readonly price: number | null;
  /** When `price` was seen: an ISO time (live) or null (the moment of the check). */
  readonly priceSeenAt: string | null;
  readonly platform: string;
  readonly typical: number | null;
  readonly lowest: { readonly price: number; readonly date: string } | null;
  readonly daysSeen: number;
  readonly since: string | null;
  readonly history: readonly PricePoint[];
  readonly note: string;
}

export function fromLive(h: PriceHistory): PriceView {
  return {
    source: 'live',
    status: h.status,
    advice: h.advice,
    headline: h.headline,
    detail: h.detail,
    price: h.latest?.price ?? null,
    priceSeenAt: h.latest?.observed_at ?? null,
    platform: h.platform,
    typical: h.typical,
    lowest: h.lowest,
    daysSeen: h.days_seen,
    since: h.since,
    history: h.history,
    note: h.note,
  };
}

export function fromSaved(r: AnalysisResult): PriceView | null {
  const p = r.price;
  if (!p) return null;
  return {
    source: 'saved',
    status: p.status,
    advice: p.advice,
    headline: p.headline,
    detail: p.detail,
    price: p.current,
    priceSeenAt: null,
    platform: p.platform || r.product.platform,
    typical: p.typical,
    lowest: p.lowest,
    daysSeen: p.days_seen,
    since: p.since,
    history: p.history ?? [],
    note: p.note,
  };
}

/**
 * Prefer HTH's latest price history. Fall back to the copy saved with the
 * check when the live one can't be loaded, or knows less than the saved one.
 */
export function pickView(
  live: PriceHistory | undefined,
  saved: PriceView | null,
): PriceView | null {
  if (live && (live.days_seen > 0 || !saved?.history.length)) return fromLive(live);
  return saved;
}

const SAVED_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const ADVICE = {
  good_time: { icon: 'thumb_up', tone: 'good' },
  wait: { icon: 'hourglass_bottom', tone: 'caution' },
  fair: { icon: 'horizontal_rule', tone: 'fair' },
} as const;

/** "Should you buy now?": the price card from the app, with a full chart. */
@Component({
  selector: 'hth-price-section',
  imports: [DatePipe, MatButtonModule, MatIconModule, PriceChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './price-section.html',
  styleUrl: './price-section.scss',
})
export class PriceSection {
  readonly result = input.required<AnalysisResult>();
  /** When the check was made, for "saved with this check on …". */
  readonly checkedAt = input<Date | null>(null);
  /** false (demo): only the prices saved with the check, no call to the API. */
  readonly useApi = input(true);

  private readonly api = inject(APP_ENVIRONMENT).apiBaseUrl;
  private readonly productUrl = computed(() => safeExternalUrl(this.result().product.url));

  /**
   * httpResource: an HTTP GET as a signal. It runs when the page opens, and
   * again if the product URL changes; undefined means "nothing to load".
   */
  protected readonly live = httpResource<PriceHistory>(() => {
    const url = this.useApi() ? this.productUrl() : null;
    return url ? { url: `${this.api}/products/price-history`, params: { url } } : undefined;
  });

  private readonly saved = computed(() => fromSaved(this.result()));
  protected readonly view = computed(() =>
    pickView(this.live.hasValue() ? this.live.value() : undefined, this.saved()),
  );
  protected readonly loading = computed(() => this.live.isLoading() && !this.live.hasValue());
  protected readonly liveError = computed(() => {
    const err = this.live.error();
    if (!err) return null;
    return err instanceof ApiError ? err.message : "Couldn't load the latest prices.";
  });
  /** Same icons and colours as the app's price card. */
  protected readonly advice = computed(() => {
    const a = this.view()?.advice;
    return a ? ADVICE[a] : { icon: 'timeline', tone: 'neutral' };
  });
  protected readonly seenAt = computed(() => {
    const at = this.view()?.priceSeenAt;
    return at ? parseServerDate(at) : null;
  });
  protected readonly shop = computed(() => shopName(this.view()?.platform ?? ''));
  protected readonly money = rupees;
  protected readonly day = (iso: string) => dayLabel(dayToMs(iso));

  protected readonly savedNote = computed(() => {
    const at = this.checkedAt();
    const day = at ? ` on ${SAVED_DAY.format(at)}` : '';
    return `Showing the prices saved with this check${day}.`;
  });

  protected retry(): void {
    this.live.reload();
  }
}
