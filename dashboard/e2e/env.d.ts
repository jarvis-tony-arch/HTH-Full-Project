// The one Node global the Playwright config reads (avoids adding @types/node).
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
