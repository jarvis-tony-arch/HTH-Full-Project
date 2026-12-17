// Small display helpers shared by the pages.

const SHOPS: Readonly<Record<string, string>> = {
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  myntra: 'Myntra',
  ajio: 'AJIO',
  nykaa: 'Nykaa',
  croma: 'Croma',
  reliance: 'Reliance Digital',
};

/** "flipkart" → "Flipkart"; unknown shops are shown as given. */
export function shopName(platform: string): string {
  return (
    SHOPS[platform] ?? (platform ? platform[0].toUpperCase() + platform.slice(1) : 'Unknown shop')
  );
}

/**
 * The backend stores times in UTC but sends them without a timezone
 * ("2026-12-11T09:30:00"). Read them as UTC, not as local time.
 */
export function parseServerDate(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(hasZone ? value : `${value}Z`);
}

const RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** 129999 → "₹1,29,999" (Indian digit grouping). */
export function rupees(value: number): string {
  return RUPEES.format(value);
}

/** 0.531 → "53%". */
export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Only http(s) links to shops are opened; anything else is ignored. */
export function safeExternalUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export type VerdictTone = 'good' | 'caution' | 'bad' | 'neutral';

/** The backend's verdict colours: green, amber (or yellow), red, grey. */
export function verdictTone(color: string): VerdictTone {
  switch (color) {
    case 'green':
      return 'good';
    case 'amber':
    case 'yellow':
      return 'caution';
    case 'red':
      return 'bad';
    default:
      return 'neutral';
  }
}
