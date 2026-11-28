import { inflateRawSync } from 'node:zlib';
import { crc32 } from './checksums.js';

export const archiveLimits = {
  bytes: 16_000_000,
  expandedBytes: 64_000_000,
  entries: 10_000,
  entryBytes: 4_000_000,
  nameCharacters: 8000,
} as const;

export class ArchiveError extends Error {
  constructor(
    message: string,
    readonly unsupported = false,
    readonly hint = 'Use an intact unencrypted ZIP/JAR with stored or Deflate members within the archive limits.',
  ) {
    super(message);
  }
}

const signatures = {
  local: 0x04034b50,
  central: 0x02014b50,
  centralSignature: 0x05054b50,
  end: 0x06054b50,
  descriptor: 0x08074b50,
} as const;
const needsDescriptor = 0x0008;
const utf8Name = 0x0800;
const encrypted = 0x2041;
const uint32Max = 0xffffffff;
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

interface DirectoryEntry {
  name: string;
  encodedName: Buffer;
  flags: number;
  method: number;
  crc: number;
  size: number;
  compressed: number;
  offset: number;
}

function decodeName(bytes: Buffer, label: string): string {
  try {
    return utf8.decode(bytes);
  } catch {
    throw new ArchiveError(`${label} is not valid UTF-8.`);
  }
}

function checkRange(offset: number, size: number, end: number): void {
  if (!Number.isSafeInteger(offset) || offset < 0 || size < 0 || offset > end - size) {
    throw new ArchiveError('Archive contains a truncated or invalid record range.');
  }
}

export class ZipArchiveReader {
  private readonly entries = new Map<string, DirectoryEntry>();
  private readonly expanded = new Map<string, Buffer>();
  private readonly centralStart: number;

  /** The caller gives this reader a private snapshot of the supplied bytes. */
  constructor(private readonly data: Buffer) {
    const end = this.endRecord();
    const { count, offset, size } = this.directoryInfo(end);
    this.centralStart = end - size;
    checkRange(this.centralStart, size, end);
    // PKWARE APPNOTE 6.3.10, §§4.3.12, 4.3.16. A prepended stub may
    // precede the origin used by the stored offsets. The central size is
    // measured backward from its footer, so every member uses the same shift.
    const shift = this.centralStart - offset;
    if (shift < 0) throw new ArchiveError('Archive central directory offset is invalid.');
    this.indexDirectory(count, shift, end);
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  read(name: string): Uint8Array | undefined {
    const entry = this.entries.get(name);
    if (!entry) return;
    let bytes = this.expanded.get(name);
    if (!bytes) {
      bytes = this.readMember(entry);
      this.expanded.set(name, bytes);
    }
    return Buffer.from(bytes);
  }

  private endRecord(): number {
    const endHeaderSize = 22;
    const first = Math.max(0, this.data.length - endHeaderSize - 0xffff);
    for (let at = this.data.length - endHeaderSize; at >= first; at--) {
      if (this.data.readUInt32LE(at) === signatures.end &&
          at + endHeaderSize + this.data.readUInt16LE(at + 20) === this.data.length) {
        return at;
      }
    }
    throw new ArchiveError('Archive has no complete ZIP end record.');
  }

  private directoryInfo(end: number): { count: number; offset: number; size: number } {
    const count = this.data.readUInt16LE(end + 10);
    if (this.data.readUInt16LE(end + 4) || this.data.readUInt16LE(end + 6) ||
        this.data.readUInt16LE(end + 8) !== count) {
      throw new ArchiveError('Split/multi-disk archives are unsupported.', true);
    }
    const size = this.data.readUInt32LE(end + 12);
    const offset = this.data.readUInt32LE(end + 16);
    if (count === 0xffff || size === uint32Max || offset === uint32Max) {
      throw new ArchiveError('ZIP64 directory entries are unsupported.', true);
    }
    if (count > archiveLimits.entries) {
      throw new ArchiveError(`Archive exceeds ${archiveLimits.entries} entries.`, true);
    }
    return { count, offset, size };
  }

  private indexDirectory(count: number, shift: number, end: number): void {
    let cursor = this.centralStart;
    let declaredSize = 0;
    for (let index = 0; index < count; index++) {
      const { entry, next } = this.directoryEntry(cursor, shift, end);
      cursor = next;
      declaredSize += entry.size;
      if (declaredSize > archiveLimits.expandedBytes) {
        throw new ArchiveError(`Archive exceeds ${archiveLimits.expandedBytes} declared expanded bytes.`, true);
      }
      if (!entry.name.endsWith('/')) this.entries.set(entry.name, entry);
    }
    // The central directory can end in a signature record (§4.3.13).
    if (cursor !== end && (cursor + 6 > end || this.data.readUInt32LE(cursor) !== signatures.centralSignature ||
        cursor + 6 + this.data.readUInt16LE(cursor + 4) !== end)) {
      throw new ArchiveError('Archive central directory size/count is inconsistent.');
    }
  }

  private directoryEntry(at: number, shift: number, end: number): { entry: DirectoryEntry; next: number } {
    checkRange(at, 46, end);
    const data = this.data;
    if (data.readUInt32LE(at) !== signatures.central) {
      throw new ArchiveError('Archive central directory entry is invalid.');
    }
    const nameAt = at + 46;
    const extraAt = nameAt + data.readUInt16LE(at + 28);
    const extraEnd = extraAt + data.readUInt16LE(at + 30);
    const next = extraEnd + data.readUInt16LE(at + 32);
    checkRange(nameAt, next - nameAt, end);
    const encodedName = data.subarray(nameAt, extraAt);
    const extraFields = this.extraFields(extraAt, extraEnd);

    const flags = data.readUInt16LE(at + 8);
    const method = data.readUInt16LE(at + 10);
    const size = data.readUInt32LE(at + 24);
    const compressed = data.readUInt32LE(at + 20);
    const relative = data.readUInt32LE(at + 42);
    const disk = data.readUInt16LE(at + 34);
    if (size === uint32Max || compressed === uint32Max || relative === uint32Max || disk === 0xffff) {
      throw new ArchiveError('ZIP64 member metadata is unsupported.', true);
    }
    if (disk) throw new ArchiveError('Split archive members are unsupported.', true);
    if (flags & encrypted) throw new ArchiveError('Encrypted archive members are unsupported.', true);
    if (method !== 0 && method !== 8) {
      throw new ArchiveError(`Archive compression method ${method} is unsupported.`, true);
    }
    const name = this.memberName(encodedName, flags, extraFields.get(0x7075));
    if (size > archiveLimits.entryBytes) {
      throw new ArchiveError(`Archive member ${name} exceeds ${archiveLimits.entryBytes} expanded bytes.`, true);
    }
    const offset = relative + shift;
    checkRange(offset, 30, this.centralStart);
    return { entry: { name, encodedName, flags, method, size, compressed, offset, crc: data.readUInt32LE(at + 16) }, next };
  }

  private extraFields(at: number, end: number): Map<number, Buffer> {
    const fields = new Map<number, Buffer>();
    while (at < end) {
      checkRange(at, 4, end);
      const type = this.data.readUInt16LE(at);
      const size = this.data.readUInt16LE(at + 2);
      at += 4;
      checkRange(at, size, end);
      if (!fields.has(type)) fields.set(type, this.data.subarray(at, at + size));
      at += size;
    }
    return fields;
  }

  private memberName(encodedName: Buffer, flags: number, unicode?: Buffer): string {
    // APPNOTE 6.3.10, §4.6.9 and Appendix D. Use Info-ZIP's alternate
    // spelling only for a recognized version bound to these exact name
    // bytes. The language-encoding flag already declares an authoritative UTF-8 name.
    const useUnicode = !(flags & utf8Name) && unicode && unicode.length >= 5 &&
      unicode[0] === 1 && unicode.readUInt32LE(1) === crc32(encodedName);
    const name = useUnicode
      ? decodeName(unicode.subarray(5), 'Archive Unicode member name')
      : decodeName(encodedName, 'Archive member name');
    if (!name || name.includes('\0')) {
      throw new ArchiveError('Archive member names require at least one character without NUL.');
    }
    if (name.length > archiveLimits.nameCharacters) {
      throw new ArchiveError(`Archive member name exceeds ${archiveLimits.nameCharacters} characters.`, true);
    }
    return name;
  }

  private readMember(entry: DirectoryEntry): Buffer {
    const { name, offset, flags, method, compressed } = entry;
    const data = this.data;
    if (data.readUInt32LE(offset) !== signatures.local) {
      throw new ArchiveError(`Archive member ${name} has no valid local header.`);
    }
    const nameAt = offset + 30;
    const extraAt = nameAt + data.readUInt16LE(offset + 26);
    const contentAt = extraAt + data.readUInt16LE(offset + 28);
    checkRange(nameAt, contentAt - nameAt, this.centralStart);
    checkRange(contentAt, compressed, this.centralStart);
    if (data.readUInt16LE(offset + 6) !== flags || data.readUInt16LE(offset + 8) !== method ||
        !entry.encodedName.equals(data.subarray(nameAt, extraAt))) {
      throw new ArchiveError(`Archive member ${name} headers disagree.`);
    }

    if (!(flags & needsDescriptor)) this.checkLocalSizes(entry, extraAt, contentAt);
    const bytes = this.expand(entry, data.subarray(contentAt, contentAt + compressed));
    if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) {
      throw new ArchiveError(`Archive member ${name} has an invalid expanded size or CRC.`);
    }
    if (flags & needsDescriptor) this.checkDescriptor(entry, contentAt + compressed);
    return bytes;
  }

  private checkLocalSizes(entry: DirectoryEntry, extraAt: number, contentAt: number): void {
    const { offset, name, size, compressed, crc } = entry;
    const data = this.data;
    this.extraFields(extraAt, contentAt);
    const localSize = data.readUInt32LE(offset + 22);
    const localCompressed = data.readUInt32LE(offset + 18);
    if (localSize === uint32Max || localCompressed === uint32Max) {
      throw new ArchiveError('Local ZIP64 member sizes are unsupported.', true);
    }
    if (localSize !== size || localCompressed !== compressed || data.readUInt32LE(offset + 14) !== crc) {
      throw new ArchiveError(`Archive member ${name} sizes/checksum headers disagree.`);
    }
  }

  private expand(entry: DirectoryEntry, input: Buffer): Buffer {
    if (entry.method === 0) return Buffer.from(input);
    // ZIP compression method 8 carries the raw RFC 1951 §3 stream.
    // Bound the actual expansion independently of its declared size.
    try {
      return inflateRawSync(input, { maxOutputLength: archiveLimits.entryBytes });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
        throw new ArchiveError(`Archive member ${entry.name} exceeds ${archiveLimits.entryBytes} expanded bytes.`, true);
      }
      throw new ArchiveError(`Archive member ${entry.name} has invalid Deflate data.`);
    }
  }

  private checkDescriptor(entry: DirectoryEntry, at: number): void {
    const data = this.data;
    // APPNOTE 6.3.10, §4.3.9. The optional signature can also be the
    // CRC of an unsigned descriptor. Accept the signed shape only when
    // the following CRC and both sizes agree, then try the unsigned shape.
    const matches = (start: number) => start + 12 <= this.centralStart &&
      data.readUInt32LE(start) === entry.crc && data.readUInt32LE(start + 4) === entry.compressed &&
      data.readUInt32LE(start + 8) === entry.size;
    const signed = at + 4 <= this.centralStart && data.readUInt32LE(at) === signatures.descriptor;
    if (!(signed && matches(at + 4)) && !matches(at)) {
      throw new ArchiveError(`Archive member ${entry.name} has an invalid data descriptor.`);
    }
  }
}
