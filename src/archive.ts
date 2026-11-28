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
  zip64End: 0x06064b50,
  zip64Locator: 0x07064b50,
  descriptor: 0x08074b50,
} as const;
const needsDescriptor = 0x0008;
const utf8Name = 0x0800;
const encrypted = 0x2041;
const uint32Max = 0xffffffff;
const zip64EndBytes = Buffer.from([0x50, 0x4b, 0x06, 0x06]);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

interface DirectoryInfo {
  count: number;
  offset: number;
  size: number;
  end: number;
}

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
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || offset < 0 || size < 0 || offset > end - size) {
    throw new ArchiveError('Archive contains a truncated or invalid record range.');
  }
}

function safeZip64Value(value: bigint, error: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new ArchiveError(error, true);
  return Number(value);
}

/** APPNOTE 6.3.10, §4.5.3. Values appear in field order, and only the
 * sentinel fields have replacements. The disk number occupies four bytes. */
function zip64Fields(extra: Buffer | undefined, incomplete: string, tooLarge: string) {
  let at = 0;
  return (width: 4 | 8): number => {
    if (!extra || at + width > extra.length) throw new ArchiveError(incomplete);
    const value = width === 4 ? extra.readUInt32LE(at) : safeZip64Value(extra.readBigUInt64LE(at), tooLarge);
    at += width;
    return value;
  };
}

export class ZipArchiveReader {
  private readonly entries = new Map<string, DirectoryEntry>();
  private readonly expanded = new Map<string, Buffer>();
  private readonly centralStart: number;
  private readonly data: Buffer;
  readonly names: readonly string[];

  constructor(bytes: Uint8Array) {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('Archive data must be bytes.');
    if (bytes.byteLength > archiveLimits.bytes) {
      throw new ArchiveError(`Archive exceeds ${archiveLimits.bytes} bytes.`, true);
    }
    this.data = Buffer.from(bytes);
    const { count, offset, size, end } = this.directoryInfo(this.endRecord());
    if (count > archiveLimits.entries) {
      throw new ArchiveError(`Archive exceeds ${archiveLimits.entries} entries.`, true);
    }
    this.centralStart = end - size;
    // PKWARE APPNOTE 6.3.10, §§4.3.12, 4.3.16. A prepended stub may
    // precede the origin used by the stored offsets. The central size is
    // measured backward from its footer, so every member uses the same shift.
    const shift = this.centralStart - offset;
    if (shift < 0) throw new ArchiveError('Archive central directory offset is invalid.');
    checkRange(this.centralStart, size, end);
    this.indexDirectory(count, shift, end);
    this.names = Object.freeze([...this.entries.keys()]);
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

  private directoryInfo(end: number): DirectoryInfo {
    const count = this.data.readUInt16LE(end + 10);
    if (this.data.readUInt16LE(end + 4) || this.data.readUInt16LE(end + 6) ||
        this.data.readUInt16LE(end + 8) !== count) {
      throw new ArchiveError('Split/multi-disk archives are unsupported.', true);
    }
    const size = this.data.readUInt32LE(end + 12);
    const offset = this.data.readUInt32LE(end + 16);
    if (count === 0xffff || size === uint32Max || offset === uint32Max) return this.zip64DirectoryInfo(end);
    return { count, offset, size, end };
  }

  private zip64Value(at: number): number {
    return safeZip64Value(this.data.readBigUInt64LE(at), 'Archive ZIP64 value exceeds the supported resource range.');
  }

  private zip64DirectoryInfo(end: number): DirectoryInfo {
    const data = this.data;
    const locator = end - 20;
    checkRange(locator, 20, end);
    if (data.readUInt32LE(locator) !== signatures.zip64Locator) {
      throw new ArchiveError('Archive is missing its ZIP64 locator.');
    }
    if (data.readUInt32LE(locator + 4) || data.readUInt32LE(locator + 16) !== 1) {
      throw new ArchiveError('Split ZIP64 archives are unsupported.', true);
    }

    const reported = this.zip64Value(locator + 8);
    // APPNOTE 6.3.10, §§4.3.14–4.3.15. The locator immediately follows
    // the variable-length ZIP64 end record. A prepended stub can shift
    // the locator's recorded offset. A fallback candidate must end at the locator.
    const fits = (at: number) => at >= 0 && at <= locator - 56 &&
      data.readUInt32LE(at) === signatures.zip64End &&
      data.readBigUInt64LE(at + 4) === BigInt(locator - at - 12);
    let record = reported;
    if (!fits(record)) {
      const last = locator - 56;
      record = last < 0 ? -1 : data.lastIndexOf(zip64EndBytes, last);
      while (record > 0 && !fits(record)) record = data.lastIndexOf(zip64EndBytes, record - 1);
    }
    if (!fits(record)) throw new ArchiveError('Archive has an invalid ZIP64 end record.');
    const countOnDisk = this.zip64Value(record + 24);
    const count = this.zip64Value(record + 32);
    if (data.readUInt32LE(record + 16) || data.readUInt32LE(record + 20) || countOnDisk !== count) {
      throw new ArchiveError('Split ZIP64 archives are unsupported.', true);
    }
    return { count, size: this.zip64Value(record + 40), offset: this.zip64Value(record + 48), end: record };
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
    const take = zip64Fields(extraFields.get(1), 'Archive ZIP64 member metadata is incomplete.',
      'Archive ZIP64 member exceeds the supported resource range.');
    const size32 = data.readUInt32LE(at + 24);
    const compressed32 = data.readUInt32LE(at + 20);
    const relative32 = data.readUInt32LE(at + 42);
    const disk16 = data.readUInt16LE(at + 34);
    const size = size32 === uint32Max ? take(8) : size32;
    const compressed = compressed32 === uint32Max ? take(8) : compressed32;
    const relative = relative32 === uint32Max ? take(8) : relative32;
    const disk = disk16 === 0xffff ? take(4) : disk16;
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
    if (flags & needsDescriptor) {
      const wide = data.readUInt32LE(offset + 18) === uint32Max || data.readUInt32LE(offset + 22) === uint32Max;
      this.checkDescriptor(entry, contentAt + compressed, wide);
    }
    return bytes;
  }

  private checkLocalSizes(entry: DirectoryEntry, extraAt: number, contentAt: number): void {
    const { offset, name, size, compressed, crc } = entry;
    const data = this.data;
    const take = zip64Fields(this.extraFields(extraAt, contentAt).get(1),
      'Archive local ZIP64 sizes are incomplete.', 'Archive local ZIP64 size exceeds the supported range.');
    const size32 = data.readUInt32LE(offset + 22);
    const compressed32 = data.readUInt32LE(offset + 18);
    const localSize = size32 === uint32Max ? take(8) : size32;
    const localCompressed = compressed32 === uint32Max ? take(8) : compressed32;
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

  private checkDescriptor(entry: DirectoryEntry, at: number, wide: boolean): void {
    const data = this.data;
    // APPNOTE 6.3.10, §4.3.9. The optional signature can also be the
    // CRC of an unsigned descriptor. Accept the signed shape only when
    // the following CRC and both sizes agree, then try the unsigned shape.
    const size = wide ? 20 : 12;
    const matches = (start: number) => {
      if (start + size > this.centralStart || data.readUInt32LE(start) !== entry.crc) return false;
      if (wide) {
        return this.zip64Value(start + 4) === entry.compressed && this.zip64Value(start + 12) === entry.size;
      }
      return data.readUInt32LE(start + 4) === entry.compressed && data.readUInt32LE(start + 8) === entry.size;
    };
    const signed = at + 4 <= this.centralStart && data.readUInt32LE(at) === signatures.descriptor;
    if (!(signed && matches(at + 4)) && !matches(at)) {
      throw new ArchiveError(`Archive member ${entry.name} has an invalid data descriptor.`);
    }
  }
}
