import { createHash } from 'node:crypto';
import { create as loadFont, type Font } from 'fontkit';
import { z } from 'zod';

export const maxFontFaceBytes = 16_000_000;
export const maxFontRegistryBytes = 64_000_000;
const maxBase64Length = Math.ceil(maxFontFaceBytes / 3) * 4;
export const maxFontFamilies = 64;
export const maxFontFacesPerFamily = 18;

export class FontAssetError extends Error {
  constructor(message: string, readonly unsupported = false) {
    super(message);
    this.name = 'FontAssetError';
  }
}

type FontTables = ReadonlyMap<string, Buffer>;
interface FontSnapshot {
  font: Font;
  tables: FontTables;
  names: FontNameTable;
  notices: string[];
  bytes: number;
}

const snapshots = new Map<string, FontSnapshot>();
let cachedBytes = 0;

/** OpenType 1.9.1, The OpenType Font File, Table Directory. Distinguish
 * a static single face before passing its bounded tables to FontKit.
 * https://learn.microsoft.com/en-us/typography/opentype/spec/otff#table-directory */
function readTables(bytes: Buffer): FontTables {
  const version = bytes.length >= 12 ? bytes.readUInt32BE(0) : 0;
  if (version !== 0x00010000 && version !== 0x4f54544f) {
    throw new FontAssetError('Use a single TrueType TTF or OpenType CFF font. Convert collections or WOFF before importing.', true);
  }
  const count = bytes.readUInt16BE(4);
  const directoryEnd = 12 + count * 16;
  if (count === 0 || count > 256 || directoryEnd > bytes.length) {
    throw new FontAssetError('Malformed font table directory.');
  }
  const tables = new Map<string, Buffer>();
  for (let offset = 12; offset < directoryEnd; offset += 16) {
    const tag = bytes.toString('latin1', offset, offset + 4);
    const start = bytes.readUInt32BE(offset + 8);
    const length = bytes.readUInt32BE(offset + 12);
    if (tables.has(tag) || start < directoryEnd || start + length > bytes.length) {
      throw new FontAssetError('Font tables must be unique and remain inside their snapshot.');
    }
    tables.set(tag, bytes.subarray(start, start + length));
  }
  if (tables.has('fvar')) {
    throw new FontAssetError('Use a static TTF or OTF instance for each requested weight and italic face.', true);
  }
  if (!tables.has('cmap') || !tables.has('name') || !tables.has('head')) {
    throw new FontAssetError('Font needs head, name and character-map tables.');
  }
  const os = tables.get('OS/2');
  if (tables.get('head')!.length < 54 || (os && os.length < 68)) {
    throw new FontAssetError('Truncated font metric tables.');
  }
  return tables;
}

const legalNames = new Set([0, 13, 14]);
interface FontNameRecord { field: number; value: Buffer; platform?: number; name?: number }
interface FontNameTable { header: Buffer; records: FontNameRecord[] }

/** OpenType 1.9.1, Naming Table, versions 0 and 1 and Name IDs. The two
 * arrays share one string store. Check every record before retaining
 * embedded copyright, license and license-URL strings.
 * https://learn.microsoft.com/en-us/typography/opentype/spec/name */
function readNameTable(table: Buffer): FontNameTable {
  if (table.length < 6) throw new FontAssetError('Truncated font naming table.');
  const version = table.readUInt16BE(0);
  const count = table.readUInt16BE(2);
  const strings = table.readUInt16BE(4);
  const end = 6 + count * 12;
  if (version > 1 || end > strings || strings > table.length) {
    throw new FontAssetError('Malformed font naming table.');
  }
  const read = (field: number): Buffer => {
    const length = table.readUInt16BE(field);
    const start = strings + table.readUInt16BE(field + 2);
    if (start + length > table.length) throw new FontAssetError('Font names exceed their string storage.');
    return table.subarray(start, start + length);
  };
  const records: FontNameRecord[] = [];
  for (let row = 6; row < end; row += 12) {
    records.push({ field: row + 8, value: read(row + 8), platform: table.readUInt16BE(row), name: table.readUInt16BE(row + 6) });
  }
  let headerEnd = end;
  if (version === 1) {
    if (end + 2 > strings) throw new FontAssetError('Truncated font language tags.');
    const languageEnd = end + 2 + table.readUInt16BE(end) * 4;
    if (languageEnd > strings) throw new FontAssetError('Malformed font language tags.');
    for (let row = end + 2; row < languageEnd; row += 4) records.push({ field: row, value: read(row) });
    headerEnd = languageEnd;
  }
  return { header: table.subarray(0, headerEnd), records };
}

function readNotices({ records }: FontNameTable): string[] {
  const notices = new Set<string>();
  for (const { platform, name, value } of records) {
    if (name === undefined || !legalNames.has(name) || value.length === 0) continue;
    const unicode = platform === 0 || platform === 3;
    const notice = unicode && value.length % 2 === 0
      ? Buffer.from(value).swap16().toString('utf16le')
      : value.toString('latin1');
    notices.add(notice);
  }
  return [...notices];
}

export function decodeFontSnapshot(data: string): FontSnapshot {
  if (data.length > maxBase64Length) throw new FontAssetError('A font face exceeds 16000000 decoded bytes.', true);
  const key = createHash('sha256').update(data).digest('hex');
  const cached = snapshots.get(key);
  if (cached) {
    snapshots.delete(key);
    snapshots.set(key, cached);
    return cached;
  }
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > maxFontFaceBytes) throw new FontAssetError('A font face exceeds 16000000 decoded bytes.', true);
  if (bytes.length === 0 || bytes.toString('base64') !== data) {
    throw new FontAssetError('Font data must be canonical Base64.');
  }
  const tables = readTables(bytes);
  const names = readNameTable(tables.get('name')!);
  const notices = readNotices(names);
  let font: Font;
  try {
    font = loadFont(bytes) as Font;
    if (!font.familyName || !font.postscriptName || !font.unitsPerEm || font.numGlyphs <= 0 ||
        !Number.isFinite(font.ascent - font.descent)) throw new Error('Missing font metrics.');
    font.layout('Inkstick');
  } catch {
    throw new FontAssetError('The font snapshot cannot be decoded or measured.');
  }
  const snapshot = { font, tables, names, notices, bytes: bytes.length };
  while (snapshots.size >= 32 || cachedBytes + snapshot.bytes > maxFontRegistryBytes) {
    const [oldest, entry] = snapshots.entries().next().value!;
    snapshots.delete(oldest);
    cachedBytes -= entry.bytes;
  }
  snapshots.set(key, snapshot);
  cachedBytes += snapshot.bytes;
  return snapshot;
}

export const FontNameSchema = z.string().min(1).max(200)
  .refine(name => name.trim() === name && !/[\x00-\x1f\x7f<>]/.test(name),
    'Use a nonblank font family name without control characters or markup.')
  .meta({ id: 'FontName' });

export const FontFaceSchema = z.strictObject({
  data: z.string().min(1).max(maxBase64Length),
  weight: z.number().int().min(100).max(900).default(400),
  italic: z.boolean().default(false),
}).superRefine(({ data }, context) => {
  try { decodeFontSnapshot(data); }
  catch (error) {
    context.addIssue({ code: 'custom', path: ['data'], message: error instanceof Error ? error.message : String(error) });
  }
}).meta({ id: 'FontFace' });
export type FontFace = z.infer<typeof FontFaceSchema>;

export const FontFamilySchema = z.strictObject({
  faces: z.array(FontFaceSchema).min(1).max(maxFontFacesPerFamily),
  license: z.string().max(64_000).optional(),
  source: z.string().max(8_000).optional(),
}).superRefine(({ faces }, context) => {
  const styles = new Set<string>();
  for (const [index, face] of faces.entries()) {
    const style = `${face.weight}/${face.italic}`;
    if (styles.has(style)) {
      context.addIssue({ code: 'custom', path: ['faces', index], message: 'Each weight/italic combination needs one face.' });
    }
    styles.add(style);
  }
}).meta({ id: 'FontFamily' });
export type FontFamily = z.infer<typeof FontFamilySchema>;

export const FontsSchema = z.record(FontNameSchema, FontFamilySchema).superRefine((registry, context) => {
  const families = Object.keys(registry);
  const names = new Set(families.map(name => name.toLowerCase()));
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (families.length > maxFontFamilies) issue('A diagram supports at most 64 font families.');
  if (families.length !== names.size) issue('Font family names must be unique ignoring case.');
  if (names.has('diagram') || names.has('mono')) issue('diagram and mono are reserved backend font references.');
  const total = Object.values(registry).reduce((sum, family) => sum + family.faces.reduce((bytes, face) =>
    bytes + Buffer.byteLength(face.data, 'base64'), 0), 0);
  if (total > maxFontRegistryBytes) issue('Font resources exceed 64000000 decoded bytes.');
}).meta({ id: 'Fonts' });
export type Fonts = z.infer<typeof FontsSchema>;

export const FontAliasesSchema = z.record(FontNameSchema, FontNameSchema).superRefine((aliases, context) => {
  const names = Object.keys(aliases);
  const folded = new Set(names.map(name => name.toLowerCase()));
  const issue = (message: string) => context.addIssue({ code: 'custom', message });
  if (names.length > maxFontFamilies) issue('A diagram supports at most 64 font aliases.');
  if (names.length !== folded.size) issue('Font alias names must be unique ignoring case.');
  if (folded.has('diagram') || folded.has('mono')) issue('diagram and mono are reserved backend font references.');
}).meta({ id: 'FontAliases' });
export type FontAliases = z.infer<typeof FontAliasesSchema>;

export function fontNames(fonts?: Readonly<Record<string, unknown>>): Map<string, string> {
  return new Map(Object.keys(fonts ?? {}).map(name => [name.toLowerCase(), name]));
}

export function directFontTarget(target: string, names: ReadonlyMap<string, string>): string | undefined {
  if (target === 'diagram' || target === 'mono') return target;
  return names.get(target.toLowerCase());
}

/** Resolve aliases against captured families or the two bundled references.
 * An alias target never consults the alias table. */
export function fontReferences(fonts?: Readonly<Fonts>, aliases?: Readonly<FontAliases>): Map<string, string> {
  const names = fontNames(fonts);
  const references = new Map(names);
  for (const [name, target] of Object.entries(aliases ?? {})) {
    const actual = directFontTarget(target, names);
    if (actual) references.set(name.toLowerCase(), actual);
  }
  return references;
}

export function fontFace(bytes: Uint8Array, options: Partial<Pick<FontFace, 'weight' | 'italic'>> = {}): FontFace {
  if (bytes.byteLength > maxFontFaceBytes) throw new FontAssetError('A font face exceeds 16000000 decoded bytes.', true);
  const data = Buffer.from(bytes).toString('base64');
  const { tables } = decodeFontSnapshot(data);
  // OpenType 1.9.1 OS/2 usWeightClass and fsSelection; head macStyle
  // supplies the italic flag for a font without an OS/2 table.
  // https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fsselection
  const os = tables.get('OS/2');
  const weight = options.weight ?? (os ? Math.min(900, Math.max(100, os.readUInt16BE(4))) : 400);
  const italic = options.italic ?? Boolean(os ? os.readUInt16BE(62) & 1 : tables.get('head')!.readUInt16BE(44) & 2);
  return FontFaceSchema.parse({ data, weight, italic });
}

export function fontFamily(inputs: readonly (Uint8Array | FontFace)[],
  options: Pick<FontFamily, 'license' | 'source'> = {}): FontFamily {
  const faces = inputs.map(input => input instanceof Uint8Array ? fontFace(input) : FontFaceSchema.parse(input));
  const embedded = new Set(faces.flatMap(face => decodeFontSnapshot(face.data).notices));
  const license = options.license ?? (embedded.size ? [...embedded].join('\n\n') : undefined);
  return FontFamilySchema.parse({ faces, ...(license !== undefined && { license }), ...(options.source !== undefined && { source: options.source }) });
}
