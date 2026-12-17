// The saved analysis: what POST /analyze-reviews returned when the product was
// checked (backend/app/schemas.py AnalyzeReviewsResponse). The backend types
// most of these as Dict[str, Any], so the shapes below come from the services
// that build them and from a real saved result (website/demo-result.json).
// Fields that older saved checks may not have are optional.

/** One review excerpt. */
export interface Quote {
  readonly text: string;
  readonly rating: number;
  readonly platform: string;
  readonly helpful?: number;
  readonly sentiment?: string;
}

export interface ProductInfo {
  readonly title: string;
  readonly brand?: string;
  readonly platform: string;
  readonly url: string;
  readonly image?: string;
  readonly price?: number | null;
  readonly rating?: number | null;
  readonly rating_count?: number | null;
}

export interface Verdict {
  readonly label: string;
  readonly color: string;
  readonly score?: number | null;
  readonly sentence: string;
  readonly reasons: readonly string[];
}

export interface Confidence {
  readonly level: string;
  readonly text: string;
  readonly reasons: readonly string[];
}

export interface Aspect {
  readonly label: string;
  readonly mentions: number;
  readonly positive: number;
  readonly negative: number;
  /** null when too few buyers mention it to judge. */
  readonly positive_share: number | null;
  readonly quotes: { readonly positive: readonly Quote[]; readonly negative: readonly Quote[] };
}

/** A product-specific topic (e.g. "Battery" for earbuds), in result.details. */
export interface DetailAspect extends Aspect {
  readonly key: string;
}

export interface TrustFlag {
  readonly signal: string;
  readonly severity: string;
  readonly text: string;
}

export interface TrustSign {
  readonly signal: string;
  readonly label: string;
  readonly explain: string;
  readonly strong: boolean;
  readonly count: number;
  readonly share: number;
  readonly examples: readonly Quote[];
}

export interface Trust {
  readonly score: number | null;
  readonly level: string;
  readonly checked: number;
  readonly suspicious_count: number;
  readonly suspicious_share: number;
  readonly flags: readonly TrustFlag[];
  readonly signs: readonly TrustSign[];
}

export type PriceStatus =
  | 'unknown'
  | 'collecting'
  | 'unsure'
  | 'stable'
  | 'lowest'
  | 'below_usual'
  | 'above_usual'
  | 'usual';

export interface PricePoint {
  /** ISO date (one point per day, the day's lowest price in IST). */
  readonly date: string;
  readonly price: number;
}

/** "Should you buy now?" (price_service.insight). */
export interface PriceInsight {
  readonly current: number | null;
  readonly platform: string;
  readonly status: PriceStatus;
  readonly advice: 'good_time' | 'fair' | 'wait' | null;
  readonly headline: string;
  readonly detail: string;
  readonly lowest: { readonly price: number; readonly date: string } | null;
  /** Median of the daily lows; null until HTH has enough days. */
  readonly typical: number | null;
  readonly highest: number | null;
  readonly days_seen: number;
  readonly since: string | null;
  /** Daily lows up to the moment of the check. */
  readonly history: readonly PricePoint[];
  readonly elsewhere: {
    readonly platform: string;
    readonly label: string;
    readonly price: number;
    readonly saving: number;
    readonly url: string;
  } | null;
  readonly note: string;
}

/** One review in the Ask corpus: text, stars, platform, weight. */
export interface CorpusItem {
  readonly t: string;
  readonly r: number;
  readonly p: string;
  readonly w?: number;
}

export interface ShopListing {
  readonly platform: string;
  readonly label: string;
  readonly url?: string;
  readonly listing_rating?: number | null;
  readonly rating_count?: number | null;
  readonly sample_rating?: number | null;
  readonly reviews_read?: number;
  readonly price?: number | null;
  readonly confirmed?: boolean;
}

export interface SavedVideo {
  readonly title: string;
  readonly url: string;
  readonly channel?: string;
}

export interface IndependentSource {
  readonly source: string;
  readonly label: string;
  readonly status: string;
  readonly items?: readonly SavedVideo[];
}

export interface CrossPlatform {
  readonly shops?: readonly ShopListing[];
  readonly independent?: {
    readonly available?: boolean;
    /** e.g. "Independent opinions mostly agree with shop reviews". */
    readonly text?: string;
    readonly sources?: readonly IndependentSource[];
  };
}

export interface AnalysisResult {
  readonly product: ProductInfo;
  readonly reviews_analysed: number;
  readonly verdict: Verdict;
  readonly confidence: Confidence;
  readonly aspects: Readonly<Record<string, Aspect>>;
  readonly trust: Trust;
  readonly cross_platform?: CrossPlatform;
  readonly quotes?: readonly Quote[];
  readonly price?: PriceInsight | null;
  readonly corpus?: readonly CorpusItem[];
  readonly category?: { readonly key: string; readonly label: string } | null;
  readonly details?: readonly DetailAspect[];
}

/** GET /me/checks: one saved check (SavedCheckOut). */
export interface SavedCheck {
  readonly key: string;
  readonly title: string;
  readonly platform: string;
  readonly verdict_label: string;
  readonly verdict_color: string;
  readonly demo: boolean;
  /** ISO datetime in UTC, sent without a timezone. */
  readonly checked_at: string;
  readonly result: AnalysisResult;
}
