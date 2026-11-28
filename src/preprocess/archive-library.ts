import { posix } from 'node:path';
import { ArchiveError, archiveLimits, ZipArchiveReader } from '../archive.js';
import type { SourceLocation } from '../diagnostics.js';
import type { IncludeResolver } from './types.js';

interface ImageRequest {
  source: string;
  from?: string;
  location?: SourceLocation;
}

export interface LibraryImage {
  readonly id: string;
  readonly data: Uint8Array;
}

/** A byte-backed source library searches explicitly supplied resources. */
export interface SourceLibrary {
  readonly id: string;
  readonly include: IncludeResolver;
  readonly bytes?: number;
  readonly image?: (request: ImageRequest) => LibraryImage | undefined;
}

export interface ArchiveLibraryOptions {
  id: string;
  decode?: (bytes: Uint8Array, id: string) => string;
}

export const archiveScheme = 'archive:///';
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Snapshot a ZIP/JAR in memory and index it on first member lookup. */
export function createArchiveLibrary(bytes: Uint8Array, options: ArchiveLibraryOptions): SourceLibrary {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Archive data must be bytes.');
  const { id, decode } = options;
  if (!id || id.length > archiveLimits.nameCharacters || id.includes('\0')) {
    throw new TypeError('Archive IDs require 1–8000 characters without NUL.');
  }
  if (bytes.byteLength > archiveLimits.bytes) {
    throw new ArchiveError(`Archive exceeds ${archiveLimits.bytes} bytes.`, true);
  }

  let snapshot: Buffer | undefined = Buffer.from(bytes);
  const prefix = archiveScheme + encodeURIComponent(id) + '/';
  const identity = (name: string) => prefix + name.split('/').map(encodeURIComponent).join('/');
  const sources = new Map<string, string>();
  let reader: ZipArchiveReader | undefined;

  const resolveMember = (target: string, from?: string) => {
    if (target.startsWith(prefix)) {
      target = decodeURIComponent(target.slice(prefix.length));
    } else if (target.startsWith('<') || posix.isAbsolute(target) || /^[a-z][a-z\d+.-]*:/i.test(target)) {
      return;
    }

    // Preserve the literal member spelling alongside POSIX path resolution.
    // A member's physical origin is relative only within this same library.
    const candidates = [target, posix.normalize(target)];
    if (from?.startsWith(prefix)) {
      const origin = decodeURIComponent(from.slice(prefix.length));
      candidates.unshift(posix.join(posix.dirname(origin), target));
    }
    if (!reader) {
      reader = new ZipArchiveReader(snapshot!);
      // The public reader now owns its own snapshot. Release the copy that
      // kept member lookup stable before the lazy index existed.
      snapshot = undefined;
    }
    const archive = reader;
    const name = candidates.find(candidate => archive.has(candidate));
    return name === undefined ? undefined : { name, id: identity(name), archive };
  };

  const library: SourceLibrary = {
    id,
    bytes: bytes.byteLength,
    include({ target, from }) {
      const found = resolveMember(target, from);
      if (!found) return;
      let source = sources.get(found.name);
      if (source === undefined) {
        const member = found.archive.read(found.name)!;
        if (decode) {
          source = decode(member, found.id);
        } else {
          try {
            source = utf8.decode(member);
          } catch {
            throw new ArchiveError(`Archive member ${found.name} is not UTF-8 source text.`);
          }
        }
        sources.set(found.name, source);
      }
      return { id: found.id, source };
    },
    image({ source, from }) {
      const found = resolveMember(source, from);
      return found ? { id: found.id, data: found.archive.read(found.name)! } : undefined;
    },
  };
  return Object.freeze(library);
}
