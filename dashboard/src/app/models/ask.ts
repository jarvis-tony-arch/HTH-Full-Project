// POST /ask-reviews (backend/app/schemas.py AskReviewsRequest/Response) and
// POST /independent-opinions (OpinionsRequest/Response).
import { CorpusItem, Quote } from './analysis';

export interface AskRequest {
  /** 1 to 200 characters. */
  readonly question: string;
  /** At most 600 reviews. */
  readonly corpus: readonly CorpusItem[];
  readonly category: string;
}

/**
 * answer:  enough buyers mention it to say what most think
 * few:     "Too few buyers mention this"
 * none:    "Buyers don't talk about this"
 * unclear: the question couldn't be matched to a topic
 */
export type AskStatus = 'answer' | 'few' | 'none' | 'unclear';

export interface AskResponse {
  readonly question: string;
  readonly status: AskStatus;
  readonly topic: string;
  readonly headline: string;
  readonly answer: string;
  readonly mentions: number;
  readonly total: number;
  readonly positive_share: number | null;
  readonly positive: number;
  readonly negative: number;
  readonly neutral: number;
  /** Numbers buyers mention, e.g. battery hours: "Most say 30 to 40 hours". */
  readonly figures: { readonly text?: string } | null;
  /** Clothing: "4 say it runs small, 12 say true to size, 1 says it runs large". */
  readonly sizing: { readonly text?: string } | null;
  readonly quotes: {
    readonly positive?: readonly Quote[];
    readonly negative?: readonly Quote[];
    readonly all?: readonly Quote[];
  };
  readonly note: string;
  readonly suggestions: readonly string[];
  readonly basis: string;
}

export interface OpinionItem {
  readonly source: string;
  readonly title: string;
  readonly text: string;
  readonly channel: string;
  readonly published: string;
  readonly url: string;
  readonly comments: readonly string[];
}

export interface OpinionsResponse {
  readonly query: string;
  readonly youtube: {
    /** false when the backend has no YOUTUBE_API_KEY. */
    readonly configured: boolean;
    readonly items: readonly OpinionItem[];
    readonly error?: string | null;
  };
}
