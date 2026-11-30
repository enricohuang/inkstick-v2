import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { create as decodeFont, type Font } from 'fontkit';

interface SubsetRecord { file: string; bytes: number; sha256: string; codepoints: number[] }
interface FontManifest { sharedCodepoints: number[]; chunks: Record<string, SubsetRecord> }
export interface CjkFont { family: string; path: string; bytes: Buffer; font: Font }

const directory = new URL('../../assets/fonts/cjk/', import.meta.url);
const manifestUrl = new URL('manifest.json', directory);
const licenseUrl = new URL('../../third_party/xiaolai/LICENSE', import.meta.url);
const name = /^Inkstick CJK ([\dA-F]{4})$/;
const cached = new Map<string, CjkFont>();
let manifest: FontManifest | undefined;
let license: string | undefined;

function fontManifest(): FontManifest {
  return manifest ??= JSON.parse(readFileSync(manifestUrl,'utf8')) as FontManifest;
}

/** The renamed Xiaolai subsets carry their original OpenType 1.9.1
 * cmap mappings. Resolve the SVG family through the pinned manifest
 * to share the file between raster and outline consumers.
 * https://learn.microsoft.com/en-us/typography/opentype/spec/cmap */
export function cjkFont(family: string): CjkFont | undefined {
  const key = name.exec(family)?.[1]?.toLowerCase();
  if (!key) return;
  const previous = cached.get(key);
  if (previous) return previous;
  const entry = fontManifest().chunks[key];
  if (entry?.file !== `${key}.ttf`) return;
  const path = fileURLToPath(new URL(entry.file, directory));
  const bytes = readFileSync(path);
  if (bytes.length !== entry.bytes || createHash('sha256').update(bytes).digest('hex') !== entry.sha256)
    throw new Error(`Bundled CJK font checksum mismatch for ${entry.file}.`);
  const resource = {family,path,bytes,font:decodeFont(bytes) as Font};
  cached.set(key, resource);
  return resource;
}

/** The shared Kana marks are copied into every subset. Choose a family
 * only when its own map can shape the complete grapheme. */
export function cjkFontForGrapheme(value: string): CjkFont | undefined {
  const {chunks,sharedCodepoints} = fontManifest();
  const points = [...value].map(char=>char.codePointAt(0)!);
  const base = points.find(point=>!sharedCodepoints.includes(point)) ?? points[0];
  if (base === undefined) return;
  const block = (base >>> 8).toString(16).padStart(4,'0');
  const subset = chunks[block];
  if (subset && points.every(point=>subset.codepoints.includes(point) || sharedCodepoints.includes(point)))
    return cjkFont('Inkstick CJK ' + block.toUpperCase());
}

/** The renderer emits literal font-family names on its measured text.
 * Match these names when collecting the packaged files for resvg. */
export function cjkFontPaths(svg: string): string[] {
  if (!svg.includes('Inkstick CJK ')) return [];
  const found = new Set<string>();
  for (const match of svg.matchAll(/font-family\s*[:=]\s*['"]?\s*(Inkstick CJK [\dA-F]{4})(?=['",;\s])/g)) {
    const subset = cjkFont(match[1]!);
    if (subset) found.add(subset.path);
  }
  return [...found];
}

export function cjkFontNotice(): string {
  return license ??= 'Xiaolai SC / Inkstick CJK\n' + readFileSync(licenseUrl, 'utf8');
}

/** Child outlines retain their notice after the glyphs cease to need
 * a font file in the enclosing scene. Preserve that credit in exports. */
export function svgHasCjkFontNotice(svg: string): boolean {
  return /<metadata\b[^>]*\sdata-inkstick-cjk-license="true"/.test(svg);
}
