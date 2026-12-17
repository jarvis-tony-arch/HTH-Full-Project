import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('keeps a path inside the app', () => {
    expect(safeReturnUrl('/checks/flipkart_ABC?x=1')).toBe('/checks/flipkart_ABC?x=1');
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['another site', 'https://evil.example/'],
    ['protocol-relative', '//evil.example'],
    ['backslash trick', '/\\evil.example'],
    ['the sign-in page itself', '/signin?returnUrl=/checks'],
  ])('falls back to /checks when %s', (_name, url) => {
    expect(safeReturnUrl(url)).toBe('/checks');
  });
});
