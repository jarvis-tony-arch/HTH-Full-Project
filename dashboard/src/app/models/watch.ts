// GET /me/watch (backend/app/schemas.py WatchOut).

export interface WatchedProduct {
  /** "platform:id", e.g. "flipkart:ACCHGG7NBBMK5GGJ". */
  readonly key: string;
  readonly url: string;
  readonly title: string;
  readonly platform: string;
  readonly image: string;
  readonly category: string;
  readonly start_price: number | null;
  readonly baseline: Readonly<Record<string, number>>;
  readonly created_at: string;
}
