import { ExpressionFailure } from './expression-failure.js';
import { httpSourceUrl, isHttpSource } from './source-url.js';
import type { AsyncIncludeResolver, IncludeSource } from './types.js';

export interface WebIncludeResolverOptions {
  headers?: HeadersInit;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export const webIncludeLimits = { bytes: 4_000_000, redirects: 5, cachedUrls: 256, timeoutMs: 15_000 } as const;
const redirectCodes = new Set([301, 302, 303, 307, 308]);
const workHint = 'Reduce the remote resource size or redirect chain.';

async function bodyBytes(response: Response): Promise<Uint8Array> {
  const body = response.body;
  const tooLarge = () => new ExpressionFailure(`Remote include exceeds ${webIncludeLimits.bytes} bytes.`, 0, true, workHint);
  if (Number(response.headers.get('content-length')) > webIncludeLimits.bytes) {
    await body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > webIncludeLimits.bytes) throw tooLarge();
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

/** PlantUML Preprocessing, “Including files”. Pass this resolver to an
 * async SDK entry point to fetch authored HTTP(S) modules on demand.
 * The final URL is the source ID for diagnostics and relative imports.
 * https://plantuml.com/preprocessing */
export function createWebIncludeResolver(options: WebIncludeResolverOptions = {}): AsyncIncludeResolver {
  const timeout = options.timeoutMs ?? webIncludeLimits.timeoutMs;
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 300_000)
    throw new RangeError('timeoutMs must be an integer from 1 to 300000.');
  const fetcher = options.fetch ?? globalThis.fetch;
  const supplied = new Headers(options.headers);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const cache = new Map<string, Promise<IncludeSource | undefined>>();

  const load = async (source: URL): Promise<IncludeSource | undefined> => {
    const signal = AbortSignal.timeout(timeout);
    let url = source;
    let headers: Headers | undefined = supplied;
    for (let redirects = 0;; redirects++) {
      const response = await fetcher(url.href, { headers: headers && new Headers(headers), signal, redirect: 'manual' });
      if (redirectCodes.has(response.status)) {
        await response.body?.cancel().catch(() => {});
        if (redirects === webIncludeLimits.redirects)
          throw new ExpressionFailure('Remote include exceeds five redirects.', 0, true, workHint);
        const location = response.headers.get('location');
        if (!location) throw new Error('Remote include redirect has no Location header.');
        const next = httpSourceUrl(location, url.href);
        // Fetch §4.5 removes Authorization when an origin changes.
        // These options may also carry application-specific credentials.
        // Drop every supplied header for the remaining redirect chain.
        // https://fetch.spec.whatwg.org/#http-redirect-fetch
        if (next.origin !== url.origin) headers = undefined;
        url = next;
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 404 || response.status === 410) return;
        throw new Error(`Remote include request returned HTTP ${response.status}.`);
      }
      const bytes = await bodyBytes(response);
      try {
        // Encoding §7.2's fatal mode preserves invalid text as a located
        // loading error instead of substituting one or more characters.
        // https://encoding.spec.whatwg.org/#interface-textdecoder
        return { id: url.href, source: decoder.decode(bytes) };
      } catch {
        throw new Error('Remote include is not valid UTF-8 text.');
      }
    }
  };

  return async ({ target, from }) => {
    const base = from && isHttpSource(from) ? from : undefined;
    if (target.startsWith('<') || (!base && !isHttpSource(target))) return;
    const url = httpSourceUrl(target, base);
    const key = url.href;
    let pending = cache.get(key);
    if (pending) cache.delete(key);
    else {
      if (cache.size === webIncludeLimits.cachedUrls) cache.delete(cache.keys().next().value!);
      pending = load(url);
    }
    // Reinsert a hit at the end of the LRU. A rejected request can be
    // retried without disturbing a newer promise stored for the same URL.
    cache.set(key, pending);
    try {
      const snapshot = await pending;
      return snapshot && { ...snapshot };
    } catch (error) {
      if (cache.get(key) === pending) cache.delete(key);
      throw error;
    }
  };
}
