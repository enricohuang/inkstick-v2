export const isHttpSource = (value: string): boolean => /^https?:\/\//i.test(value);

/** WHATWG URL §§4.4 and 4.7. Resolve module paths before comparing
 * origins. Fragments name client-side positions and do not identify
 * separate fetched resources. https://url.spec.whatwg.org/#urls */
export function httpSourceUrl(target: string, from?: string): URL {
  const url = new URL(target, from);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Web resources require HTTP or HTTPS.');
  if (url.username || url.password) throw new Error('Use resolver headers for URL authentication.');
  url.hash = '';
  return url;
}
