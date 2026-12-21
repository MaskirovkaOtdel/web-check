// Values derived from a scanned target are untrusted: only let http(s)
// URLs through as clickable hrefs, so a target cannot plant a
// javascript: (or data:) link that runs in the Web-Check origin on click
export const safeHref = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
};
