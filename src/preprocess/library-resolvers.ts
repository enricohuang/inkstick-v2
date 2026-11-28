import { closeSync, constants, fstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { posix } from 'node:path';
import { ArchiveError, archiveLimits } from '../archive.js';
import { archiveScheme, createArchiveLibrary, type SourceLibrary } from './archive-library.js';
import { fileSourceCandidates, type FileIncludeOptions } from './files.js';
import { httpSourceRequest, httpSourceUrl, isHttpSource } from './source-url.js';
import type { IncludeRequest } from './types.js';
import { createWebResourceLoader, WebResourceLimitError, type WebResourceOptions } from './web-resource.js';

export type LibraryResolver = (request: IncludeRequest) => SourceLibrary | undefined;
export type AsyncLibraryResolver = (request: IncludeRequest) => SourceLibrary | undefined | PromiseLike<SourceLibrary | undefined>;

export const maxLibraries = 64;
export const maxLibraryBytes = 64_000_000;

function libraryId(name: string): string {
  return isHttpSource(name) ? httpSourceUrl(name).href : posix.normalize(name);
}

/** Supply portable archives by name without looking outside the bundle. */
export function createMemoryLibraryResolver(archives: Readonly<Record<string, Uint8Array>>): LibraryResolver {
  const libraries = new Map<string, SourceLibrary>();
  let totalBytes = 0;
  for (const [name, bytes] of Object.entries(archives)) {
    if (!name || name.length > archiveLimits.nameCharacters || name.includes('\0')) {
      throw new TypeError('Archive names require 1–8000 characters without NUL.');
    }
    if (libraries.size === maxLibraries) throw new ArchiveError(`Archive bundle exceeds ${maxLibraries} libraries.`, true);
    const id = libraryId(name);
    if (libraries.has(id)) throw new ArchiveError(`Duplicate normalized archive name ${id}.`);
    const library = createArchiveLibrary(bytes, { id });
    totalBytes += library.bytes!;
    if (totalBytes > maxLibraryBytes) throw new ArchiveError(`Archive bundle exceeds ${maxLibraryBytes} bytes.`, true);
    libraries.set(id, library);
  }

  return ({ target, from }) => {
    const id = libraryId(target);
    let relative = id;
    if (from && isHttpSource(from)) {
      relative = httpSourceRequest(target, from)?.href ?? id;
    } else if (from && !from.startsWith(archiveScheme)) {
      relative = posix.join(posix.dirname(from), id);
    }
    return libraries.get(relative) ?? libraries.get(id);
  };
}

function captureFile(id: string): Buffer {
  const file = openSync(id, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const info = fstatSync(file);
    if (!info.isFile()) throw new ArchiveError('Imported archive is not a regular file.');
    const tooLarge = () => new ArchiveError(`Archive exceeds ${archiveLimits.bytes} bytes.`, true);
    if (info.size > archiveLimits.bytes) throw tooLarge();

    // An opened file can still grow under another writer. One extra byte
    // detects a changed size without allowing an unbounded read or caching a prefix.
    const data = Buffer.allocUnsafe(info.size + 1);
    let size = 0;
    while (size < data.length) {
      const read = readSync(file, data, size, data.length - size, null);
      if (read === 0) break;
      size += read;
    }
    if (size > archiveLimits.bytes) throw tooLarge();
    if (size !== info.size) throw new ArchiveError('Imported archive changed size while being read.');
    return data.subarray(0, size);
  } finally {
    closeSync(file);
  }
}

/** Resolve explicitly configured local archive paths to immutable realpath snapshots. */
export function createFileLibraryResolver(options: FileIncludeOptions = {}): LibraryResolver {
  const candidates = fileSourceCandidates(options);
  const libraries = new Map<string, SourceLibrary>();
  const { decode } = options;

  return ({ target, from }) => {
    for (const candidate of candidates(target, from)) {
      try {
        const id = realpathSync(candidate);
        const cached = libraries.get(id);
        if (cached) return cached;

        const library = createArchiveLibrary(captureFile(id), { id, decode });
        if (libraries.size === maxLibraries) libraries.delete(libraries.keys().next().value!);
        libraries.set(id, library);
        return library;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      }
    }
    return undefined;
  };
}

/** Resolve an explicitly requested HTTP(S) archive to its final URL. */
export function createWebLibraryResolver(options: WebResourceOptions = {}): AsyncLibraryResolver {
  const load = createWebResourceLoader('Remote archive', archiveLimits.bytes, options, resource => resource);
  const libraries = new Map<string, SourceLibrary>();
  return async ({ target, from }) => {
    const url = httpSourceRequest(target, from);
    if (!url) return;
    try {
      const resource = await load(url);
      if (!resource) return;

      // Several requested URLs can redirect to one physical archive.
      // Use the final URL for both the parsed snapshot and relative members.
      const { id, bytes } = resource;
      const cached = libraries.get(id);
      if (cached) return cached;

      const library = createArchiveLibrary(bytes, { id });
      if (libraries.size === maxLibraries) libraries.delete(libraries.keys().next().value!);
      libraries.set(id, library);
      return library;
    } catch (error) {
      if (error instanceof WebResourceLimitError) throw new ArchiveError(error.message, true);
      throw error;
    }
  };
}
