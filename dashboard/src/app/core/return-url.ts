/**
 * Where to go after signing in. Only paths inside this app are allowed, so a
 * link like /signin?returnUrl=https://evil.example can't send you elsewhere
 * (an "open redirect").
 */
export function safeReturnUrl(url: string | null | undefined, fallback = '/checks'): string {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) {
    return fallback;
  }
  if (url.startsWith('/signin') || url.startsWith('/signup')) return fallback;
  return url;
}
