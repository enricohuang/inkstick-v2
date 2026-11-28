import { httpSourceUrl } from './source-url.js';

export interface WebResourceOptions {
  headers?: HeadersInit;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

interface WebResource {
  id: string;
  bytes: Uint8Array;
}

export const webResourceLimits = { redirects: 5, cachedUrls: 256, timeoutMs: 15_000 } as const;
export class WebResourceLimitError extends Error {}
const redirectCodes = new Set([301, 302, 303, 307, 308]);

async function responseBytes(response: Response, label: string, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new WebResourceLimitError(`${label} exceeds ${maxBytes} bytes.`);
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw tooLarge();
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

/** Cache one snapshot promise per normalized request URL. The caller's
 * materialization runs before caching success, so decoding failures can retry. */
export function createWebResourceLoader<T>(
  label: string, maxBytes: number, options: WebResourceOptions, materialize: (resource: WebResource) => T,
): (url: URL) => Promise<T | undefined> {
  const timeout = options.timeoutMs ?? webResourceLimits.timeoutMs;
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 300_000)
    throw new RangeError('timeoutMs must be an integer from 1 to 300000.');
  const fetcher = options.fetch ?? globalThis.fetch;
  const supplied = new Headers(options.headers);
  const cache = new Map<string, Promise<T | undefined>>();

  const load = async (initial: URL): Promise<T | undefined> => {
    const signal = AbortSignal.timeout(timeout);
    let url = initial;
    let headers: Headers | undefined = supplied;
    for (let redirects = 0;; redirects++) {
      const response = await fetcher(url.href, { headers: headers && new Headers(headers), signal, redirect: 'manual' });
      if (redirectCodes.has(response.status)) {
        await response.body?.cancel().catch(() => {});
        if (redirects === webResourceLimits.redirects)
          throw new WebResourceLimitError(`${label} exceeds five redirects.`);
        const location = response.headers.get('location');
        if (!location) throw new Error(`${label} redirect has no Location header.`);
        const next = httpSourceUrl(location, url.href);
        // Fetch §4.5 removes Authorization when an origin changes.
        // Supplied headers can also carry application-specific credentials,
        // so discard the full set for the remainder of the redirect chain.
        // https://fetch.spec.whatwg.org/#http-redirect-fetch
        if (next.origin !== url.origin) headers = undefined;
        url = next;
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 404 || response.status === 410) return;
        throw new Error(`${label} request returned HTTP ${response.status}.`);
      }
      return materialize({ id: url.href, bytes: await responseBytes(response, label, maxBytes) });
    }
  };

  return async (url: URL) => {
    const key = url.href;
    let pending = cache.get(key);
    if (pending) cache.delete(key);
    else {
      if (cache.size === webResourceLimits.cachedUrls) cache.delete(cache.keys().next().value!);
      pending = load(url);
    }
    cache.set(key, pending);
    try {
      return await pending;
    } catch (error) {
      if (cache.get(key) === pending) cache.delete(key);
      throw error;
    }
  };
}
