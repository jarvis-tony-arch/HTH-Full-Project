import { AnalysisResult, PriceInsight, SavedCheck } from '../models/analysis';
import { AskResponse } from '../models/ask';
import { PriceHistory } from '../models/price';
import { WatchedProduct } from '../models/watch';

/** A realistic saved result (trimmed from website/demo-result.json). */
export function makeResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    product: {
      title: 'boAt Airdopes 141 Gen 2',
      brand: 'boAt',
      platform: 'flipkart',
      url: 'https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ',
      image: 'https://rukminim2.flixcart.com/image/airdopes.jpg',
      price: 999,
      rating: 4,
      rating_count: 7232,
    },
    reviews_analysed: 74,
    verdict: {
      label: 'Good buy',
      color: 'green',
      score: 72,
      sentence: 'Most buyers are happy, though some reviews carry little detail.',
      reasons: ['Rated 4.0★ by 7,232 buyers', '53% of reviews are one-line praise'],
    },
    confidence: {
      level: 'medium',
      text: 'Reasonably confident, but read the details.',
      reasons: ['Buyers are strongly divided (many 5★ and many 1★)'],
    },
    aspects: {
      quality: {
        label: 'Quality',
        mentions: 20,
        positive: 15,
        negative: 5,
        positive_share: 0.75,
        quotes: {
          positive: [{ text: 'Overall good', rating: 5, platform: 'flipkart' }],
          negative: [{ text: 'One earbud stopped working', rating: 1, platform: 'flipkart' }],
        },
      },
      delivery: {
        label: 'Delivery',
        mentions: 0,
        positive: 0,
        negative: 0,
        positive_share: null,
        quotes: { positive: [], negative: [] },
      },
    },
    trust: {
      score: 62,
      level: 'medium',
      checked: 49,
      suspicious_count: 26,
      suspicious_share: 0.531,
      flags: [],
      signs: [
        {
          signal: 'generic',
          label: 'One-line praise',
          explain: 'Very short 5★ reviews that say nothing about the product',
          strong: false,
          count: 26,
          share: 0.531,
          examples: [{ text: 'Just wow! What a product', rating: 5, platform: 'flipkart' }],
        },
      ],
    },
    ...overrides,
  };
}

export function makeCheck(overrides: Partial<SavedCheck> = {}): SavedCheck {
  const result = overrides.result ?? makeResult();
  return {
    key: 'flipkart:ACCHGG7NBBMK5GGJ',
    title: result.product.title,
    platform: result.product.platform,
    verdict_label: result.verdict.label,
    verdict_color: result.verdict.color,
    demo: false,
    checked_at: '2026-12-11T09:30:00',
    result,
    ...overrides,
  };
}

/** Three different checks for list tests. */
export function sampleChecks(): SavedCheck[] {
  const shirt = makeResult({
    product: {
      title: 'Roadster Women Solid T-shirt',
      platform: 'myntra',
      url: 'https://www.myntra.com/1753418',
    },
    verdict: {
      label: 'Buy with caution',
      color: 'amber',
      score: 55,
      sentence: 'Mixed.',
      reasons: [],
    },
  });
  const phone = makeResult({
    product: {
      title: 'Samsung Galaxy S24 FE 5G',
      platform: 'flipkart',
      url: 'https://www.flipkart.com/x',
    },
    verdict: { label: 'Avoid', color: 'red', score: 30, sentence: 'Problems.', reasons: [] },
  });
  return [
    makeCheck({ key: 'flipkart:ACCHGG7NBBMK5GGJ', checked_at: '2026-12-11T09:30:00' }),
    makeCheck({
      key: 'myntra:1753418',
      title: shirt.product.title,
      platform: 'myntra',
      verdict_label: 'Buy with caution',
      verdict_color: 'amber',
      checked_at: '2026-12-15T10:00:00',
      result: shirt,
    }),
    makeCheck({
      key: 'flipkart:MOBH4ZG3Z5NCBW2H',
      title: phone.product.title,
      verdict_label: 'Avoid',
      verdict_color: 'red',
      checked_at: '2026-11-30T08:00:00',
      result: phone,
    }),
  ];
}

/** The price snapshot saved inside a check (result.price). */
export function makeSavedPrice(overrides: Partial<PriceInsight> = {}): PriceInsight {
  return {
    current: 999,
    platform: 'flipkart',
    status: 'collecting',
    advice: null,
    headline: "Still learning this product's usual price",
    detail: 'HTH has prices from 2 days so far.',
    lowest: { price: 999, date: '2026-12-11' },
    typical: null,
    highest: 1049,
    days_seen: 2,
    since: '2026-12-04',
    history: [
      { date: '2026-12-04', price: 1049 },
      { date: '2026-12-11', price: 999 },
    ],
    elsewhere: null,
    note: 'Prices are the ones shown on the shop page when the product was checked with HTH.',
    ...overrides,
  };
}

/** A live answer from GET /products/price-history with a judgement. */
export function makePriceHistory(overrides: Partial<PriceHistory> = {}): PriceHistory {
  return {
    key: 'flipkart:ACCHGG7NBBMK5GGJ',
    platform: 'flipkart',
    window_days: 90,
    status: 'lowest',
    advice: 'good_time',
    headline: 'Lowest price HTH has seen',
    detail: '₹949 is the lowest price seen (usually ₹1,049).',
    latest: { price: 949, observed_at: '2026-12-16T09:00:00' },
    typical: 1049,
    lowest: { price: 949, date: '2026-12-16' },
    highest: 1099,
    days_seen: 4,
    since: '2026-11-20',
    history: [
      { date: '2026-11-20', price: 1099 },
      { date: '2026-11-28', price: 1049 },
      { date: '2026-12-04', price: 1049 },
      { date: '2026-12-16', price: 949 },
    ],
    observations: [],
    note: 'Prices are the ones shown on the shop page when the product was checked with HTH.',
    ...overrides,
  };
}

/** An Ask answer from POST /ask-reviews. */
export function makeAnswer(overrides: Partial<AskResponse> = {}): AskResponse {
  return {
    question: 'How is the battery?',
    status: 'answer',
    topic: 'battery',
    headline: 'Mostly happy',
    answer: '78% of buyers who mention it are happy (18 of 74 reviews mention it).',
    mentions: 18,
    total: 74,
    positive_share: 0.78,
    positive: 14,
    negative: 4,
    neutral: 0,
    figures: { text: 'Buyers mention 30 to 40 hours' },
    sizing: null,
    quotes: {
      positive: [{ text: 'Battery lasts all week', rating: 5, platform: 'flipkart' }],
      negative: [{ text: 'Battery drains fast', rating: 2, platform: 'flipkart' }],
    },
    note: '',
    suggestions: ['Sound quality', 'Charging'],
    basis: "HTH only counts and quotes what buyers wrote. It doesn't guess.",
    ...overrides,
  };
}

export function makeWatch(overrides: Partial<WatchedProduct> = {}): WatchedProduct {
  return {
    key: 'flipkart:ACCHGG7NBBMK5GGJ',
    url: 'https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ',
    title: 'boAt Airdopes 141 Gen 2',
    platform: 'flipkart',
    image: '',
    category: 'audio',
    start_price: 999,
    baseline: {},
    created_at: '2026-12-10T08:00:00',
    ...overrides,
  };
}
