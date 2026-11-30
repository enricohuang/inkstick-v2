import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import type { SourceDecoder } from '../source-decoding.js';
import type { IncludeResolver } from './types.js';

export interface FileIncludeOptions {
  paths?: string[];
  baseDirectory?: string;
  decode?: SourceDecoder;
}

/** Resolve filesystem capabilities from the physical caller, then its configured search path. */
export function fileSourceCandidates({ paths = [], baseDirectory = process.cwd() }: FileIncludeOptions) {
  const base = resolve(baseDirectory);
  const search = paths.map(path => resolve(base, path));
  const url = /^[a-z][a-z\d+.-]*:\/\//i;
  return (target: string, from?: string): string[] => {
    if (url.test(target) || (from && url.test(from))) return [];
    return isAbsolute(target) ? [target] :
      [resolve(from ? dirname(from) : base, target), ...search.map(path => resolve(path, target))];
  };
}

/** Explicit local-file capability. The source reader only sees supplied text. */
export function createFileIncludeResolver(options: FileIncludeOptions = {}): IncludeResolver {
  const { decode } = options;
  const candidates = fileSourceCandidates(options);
  return ({ from, target }) => {
    if (target.startsWith('<')) return undefined;
    for (const candidate of candidates(target, from)) {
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
