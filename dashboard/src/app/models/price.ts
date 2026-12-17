import { PricePoint, PriceStatus } from './analysis';

/** GET /products/price-history?url=… (backend PriceHistoryOut). */
export interface PriceHistory {
  /** "platform:id", worked out on the server from the product URL. */
  readonly key: string;
  readonly platform: string;
  readonly window_days: number;
  readonly status: PriceStatus;
  readonly advice: 'good_time' | 'fair' | 'wait' | null;
  readonly headline: string;
  readonly detail: string;
  readonly latest: { readonly price: number; readonly observed_at: string } | null;
  /** Median of the daily lows; null until HTH has prices from enough days. */
  readonly typical: number | null;
  readonly lowest: { readonly price: number; readonly date: string } | null;
  readonly highest: number | null;
  readonly days_seen: number;
  readonly since: string | null;
  /** One point per day (the lowest that day, IST), oldest first. */
  readonly history: readonly PricePoint[];
  readonly observations: readonly {
    readonly observed_at: string;
    readonly price: number;
    readonly source: string;
  }[];
  readonly note: string;
}
