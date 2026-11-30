import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import type { AsyncImageResolver, ImageResolver } from './image-resources.js';
import { InlineImageError, maxInlineImageBytes } from './images.js';
import { fileSourceCandidates, type FileIncludeOptions } from './preprocess/files.js';
import { httpSourceRequest, isHttpSource } from './preprocess/source-url.js';
import { createWebResourceLoader, WebResourceLimitError, type WebResourceOptions } from './preprocess/web-resource.js';

function readImageFile(path: string): Buffer | undefined {
  const file = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const info = fstatSync(file);
    if (!info.isFile()) return;
    const tooLarge = () => new InlineImageError(`Image file exceeds ${maxInlineImageBytes} bytes.`, true);
    if (info.size > maxInlineImageBytes) throw tooLarge();
    // Read one extra byte from the opened file to detect a concurrent
    // size change without allocating or consuming an unbounded buffer.
    const bytes = Buffer.allocUnsafe(info.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(file, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length > maxInlineImageBytes) throw tooLarge();
    if (length !== info.size) throw new Error('Image file changed size while being read.');
    return bytes.subarray(0, length);
  } finally {
    closeSync(file);
  }
}

/** Search the authored directory before the caller's configured paths.
 * Local resource lookup is an explicit capability. */
export function createFileImageResolver(
  options: Pick<FileIncludeOptions, 'baseDirectory' | 'paths'> = {},
): ImageResolver {
  const candidates = fileSourceCandidates(options);
  return ({ source, from }) => {
    if (/^[a-z][a-z\d+.-]*:/i.test(source) || from && isHttpSource(from)) return;
    const localFrom = from && !/^[a-z][a-z\d+.-]*:\/\//i.test(from) ? from : undefined;
    for (const path of candidates(source, localFrom)) {
      try {
        const bytes = readImageFile(path);
        if (bytes) return bytes;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      }
    }
  };
}

/** Use the shared HTTP(S) resource loader for bounded redirects, timeouts
 * and cache identity. Once captured, the image leaves request headers out
 * of the model. Fetch §4.5 governs cross-origin redirects.
 * https://fetch.spec.whatwg.org/#http-redirect-fetch */
export function createWebImageResolver(options: WebResourceOptions = {}): AsyncImageResolver {
  const label = 'Remote image';
  const load = createWebResourceLoader(label, maxInlineImageBytes, options, resource => resource.bytes);
  return async ({ source, from }) => {
    const request = httpSourceRequest(source, from);
    if (!request) return;
    try {
      return await load(request);
    } catch (error) {
      if (error instanceof WebResourceLimitError && error.message === `${label} exceeds ${maxInlineImageBytes} bytes.`)
        throw new InlineImageError(error.message, true);
      throw error;
    }
  };
}
