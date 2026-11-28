import { createHash } from 'node:crypto';
import { decodeFontSnapshot, FontAssetError, type FontFace } from './fonts.js';

export const exportedFontName = /^InkstickFont[0-9a-f]{24}$/;

export function fontExportName(face: FontFace): string {
  const hash = createHash('sha256').update(face.data).update(`/${face.weight}/${face.italic}`).digest('hex');
  return 'InkstickFont' + hash.slice(0, 24);
}

function checksum(data: Buffer): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const word = (data[i]! << 24) | ((data[i + 1] ?? 0) << 16) | ((data[i + 2] ?? 0) << 8) | (data[i + 3] ?? 0);
    sum = (sum + word) >>> 0;
  }
  return sum;
}

const faceNames = new Set([1, 3, 4, 6, 16]);
const styleNames = new Set([2, 17]);

/** OpenType 1.9.1 Naming Table, Name IDs. Keep the original byte
 * strings for notices, localized language tags and unrelated records.
 * Rewrite each platform's family/style names to isolate export faces.
 * https://learn.microsoft.com/en-us/typography/opentype/spec/name */
function aliasNames({ header, records }: ReturnType<typeof decodeFontSnapshot>['names'], family: string): Buffer {
  const result = Buffer.from(header);
  const text: Buffer[] = [];
  let offset = 0;
  result.writeUInt16BE(result.length, 4);
  for (const record of records) {
    const { name, platform, field } = record;
    let value = record.value;
    const label = name === undefined ? undefined : faceNames.has(name) ? family : styleNames.has(name) ? 'Regular' : undefined;
    if (label !== undefined) {
      value = platform === 0 || platform === 3 ? Buffer.from(label, 'utf16le').swap16() : Buffer.from(label, 'ascii');
    }
    if (offset + value.length > 0xffff) throw new FontAssetError('Font name storage exceeds 65535 bytes.', true);
    result.writeUInt16BE(value.length, field);
    result.writeUInt16BE(offset, field + 2);
    text.push(value);
    offset += value.length;
  }
  return Buffer.concat([result, ...text]);
}

/** OpenType 1.9.1 Table Directory and head.checksumAdjustment. The
 * export copy keeps the captured outlines and metrics. Every selected
 * face advertises normal style so a reader draws those outlines once.
 * https://learn.microsoft.com/en-us/typography/opentype/spec/otff#table-directory */
export function exportFontFace(face: FontFace, family: string): { bytes: Buffer; kind: 'ttf' | 'otf' } {
  const snapshot = decodeFontSnapshot(face.data);
  const tables = new Map(snapshot.tables);
  const kind = tables.has('CFF ') ? 'otf' : 'ttf';
  // The prior signature covers bytes changed by the new directory.
  tables.delete('DSIG');
  tables.set('name', aliasNames(snapshot.names, family));
  const head = Buffer.from(tables.get('head')!);
  head.writeUInt32BE(0, 8);
  head.writeUInt16BE(head.readUInt16BE(44) & ~3, 44);
  tables.set('head', head);
  const os = tables.get('OS/2');
  if (os) {
    const regular = Buffer.from(os);
    regular.writeUInt16BE(400, 4);
    // OS/2 fsSelection unsets italic, bold and oblique and sets regular.
    regular.writeUInt16BE((regular.readUInt16BE(62) & ~(1 | 32 | 512)) | 64, 62);
    tables.set('OS/2', regular);
  }
  const post = tables.get('post');
  if (post && post.length >= 8) {
    const upright = Buffer.from(post);
    upright.writeInt32BE(0, 4);
    tables.set('post', upright);
  }

  const count = tables.size;
  const padded = (length: number) => Math.ceil(length / 4) * 4;
  const directoryEnd = 12 + count * 16;
  const size = [...tables.values()].reduce((total, table) => total + padded(table.length), directoryEnd);
  const bytes = Buffer.alloc(size);
  bytes.writeUInt32BE(kind === 'otf' ? 0x4f54544f : 0x00010000, 0);
  bytes.writeUInt16BE(count, 4);
  const exponent = Math.floor(Math.log2(count));
  const searchRange = 16 * 2 ** exponent;
  bytes.writeUInt16BE(searchRange, 6);
  bytes.writeUInt16BE(exponent, 8);
  bytes.writeUInt16BE(count * 16 - searchRange, 10);
  let row = 12, cursor = directoryEnd, headStart = 0;
  for (const tag of [...tables.keys()].sort()) {
    const table = tables.get(tag)!;
    bytes.write(tag, row, 4, 'latin1');
    bytes.writeUInt32BE(checksum(table), row + 4);
    bytes.writeUInt32BE(cursor, row + 8);
    bytes.writeUInt32BE(table.length, row + 12);
    if (tag === 'head') headStart = cursor;
    table.copy(bytes, cursor);
    row += 16;
    cursor += padded(table.length);
  }
  bytes.writeUInt32BE((0xb1b0afba - checksum(bytes)) >>> 0, headStart + 8);
  return { bytes, kind };
}
