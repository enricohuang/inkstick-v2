import { ExpressionFailure } from './expression-failure.js';
import { httpSourceRequest } from './source-url.js';
import type { AsyncIncludeResolver } from './types.js';
import { createWebResourceLoader, webResourceLimits, WebResourceLimitError, type WebResourceOptions } from './web-resource.js';

export type WebIncludeResolverOptions = WebResourceOptions;
export const webIncludeLimits = { bytes: 4_000_000, ...webResourceLimits } as const;

/** PlantUML Preprocessing, “Including files”. Pass this resolver to an
 * async SDK entry point to fetch authored HTTP(S) modules on demand.
 * The final URL is the source ID for diagnostics and relative imports.
 * https://plantuml.com/preprocessing */
export function createWebIncludeResolver(options: WebIncludeResolverOptions = {}): AsyncIncludeResolver {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const load = createWebResourceLoader('Remote include', webIncludeLimits.bytes, options, ({ id, bytes }) => {
    try {
      // Encoding §7.2's fatal mode exposes an invalid module as a
      // located load error instead of substituting characters.
      // https://encoding.spec.whatwg.org/#interface-textdecoder
      return { id, source: decoder.decode(bytes) };
    } catch {
      throw new Error('Remote include is not valid UTF-8 text.');
    }
  });
  return async ({ target, from }) => {
    const url = httpSourceRequest(target, from);
    if (!url) return;
    try {
      const snapshot = await load(url);
      return snapshot && { ...snapshot };
    } catch (error) {
      if (error instanceof WebResourceLimitError)
        throw new ExpressionFailure(error.message, 0, true, 'Reduce the remote resource size or redirect chain.');
      throw error;
    }
  };
}
