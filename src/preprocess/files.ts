import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import type { IncludeResolver } from './types.js';

export interface FileIncludeOptions {
  paths?: string[];
  baseDirectory?: string;
  decode?: (bytes: Uint8Array, id: string) => string;
}

/** Explicit local-file capability. The source reader only sees supplied text. */
export function createFileIncludeResolver({ paths = [], baseDirectory = process.cwd(), decode }: FileIncludeOptions = {}): IncludeResolver {
  const base = resolve(baseDirectory);
  const search = paths.map(path => resolve(base, path));
  const url = /^[a-z][a-z\d+.-]*:\/\//i;
  return ({ from, target }) => {
    if (url.test(target) || (from && url.test(from)) || target.startsWith('<')) return undefined;
    const candidates = isAbsolute(target) ? [target] :
      [resolve(from ? dirname(from) : base, target), ...search.map(path => resolve(path, target))];
    for (const candidate of candidates) {
      try {
        const id = realpathSync(candidate);
        if (statSync(id).size > 4_000_000) throw new Error('Included file exceeds 4000000 bytes.');
        const data = readFileSync(id);
        return { id, source: decode ? decode(data, id) : data.toString('utf8') };
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      }
    }
    return undefined;
  };
}
