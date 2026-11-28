import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Element } from '@xmldom/xmldom';
import type { Font } from 'fontkit';
import { decodeFontSnapshot, FontAssetError } from '../fonts.js';
import { exportedFontName } from '../font-export.js';
import { readStaticSvg, svgResourceStyle } from './svg-scene.js';
import { svgFontFamily } from './svg-fonts.js';

export interface EmbeddedFace {
  bytes: Buffer;
  font: Font;
  kind: 'ttf' | 'otf';
  notices: readonly string[];
}

const declaration = /^font-family:'(InkstickFont[0-9a-f]{24})';src:url\(data:font\/(ttf|otf);base64,([a-zA-Z0-9+/=]+)\) format\('(truetype|opentype)'\)(?:;font-weight:400;font-style:normal)?$/;

/** CSS Fonts 4 §4.3 (src descriptor). Snapshot faces use file data
 * from the SVG and names validated against the actual OpenType table.
 * https://www.w3.org/TR/2026/WD-css-fonts-4-20261112/#src-desc */
export function registeredSvgFonts(root: Element): Map<string, EmbeddedFace> {
  const faces = new Map<string, EmbeddedFace>();
  let total = 0;
  for (const style of Array.from(root.getElementsByTagName('style'))) {
    const css = style.textContent ?? '';
    const snapshotSheet = style.getAttribute('data-inkstick-font-assets') === 'true';
    if (!snapshotSheet && !css.includes('InkstickFont')) continue;
    let consumed = 0;
    for (const [rule, body] of css.matchAll(/@font-face\s*\{([^{}]*)\}/g)) {
      if (!body?.trimStart().startsWith("font-family:'InkstickFont")) continue;
      const match = declaration.exec(body);
      if (!match) throw new FontAssetError('Invalid embedded font declaration.');
      consumed += rule.length;
      const family = match[1]!, extension = match[2], data = match[3]!, format = match[4];
      const { font, tables, notices } = decodeFontSnapshot(data);
      const kind = tables.has('CFF ') ? 'otf' : 'ttf';
      if (extension !== kind || format !== (kind === 'otf' ? 'opentype' : 'truetype') ||
          font.familyName !== family || font.postscriptName !== family) {
        throw new FontAssetError('Embedded font bytes must match their declared export family and format.');
      }
      const bytes = Buffer.from(data, 'base64');
      const previous = faces.get(family);
      if (previous) {
        if (!previous.bytes.equals(bytes)) throw new FontAssetError('Conflicting snapshots for SVG font ' + family + '.');
        continue;
      }
      total += bytes.length;
      if (total > 64_000_000) throw new FontAssetError('Embedded SVG fonts exceed 64000000 decoded bytes.', true);
      faces.set(family, { bytes, font, kind, notices });
    }
    if (snapshotSheet && consumed !== css.length) throw new FontAssetError('Invalid embedded font declaration.');
  }
  for (const text of [...Array.from(root.getElementsByTagName('text')), ...Array.from(root.getElementsByTagName('tspan'))]) {
    const family = svgFontFamily(svgResourceStyle(text)['font-family']);
    if (exportedFontName.test(family) && !faces.has(family)) {
      throw new FontAssetError('SVG text needs embedded bytes for font ' + family + '.');
    }
  }
  return faces;
}

export function registeredSvgFontNotices(root: Element, faces: ReadonlyMap<string, EmbeddedFace>): string[] {
  const supplied = Array.from(root.getElementsByTagName('metadata'))
    .filter(node => node.getAttribute('data-inkstick-font-license') === 'true' ||
      node.getAttribute('data-inkstick-font-licenses') === 'true')
    .map(node => node.textContent ?? '').filter(Boolean);
  const embedded = Array.from(faces.values()).flatMap(face => face.notices)
    .filter(notice => !supplied.some(text => text.includes(notice)));
  return [...new Set([...supplied, ...embedded])];
}

export function mergeRegisteredSvgFonts(target: Map<string, EmbeddedFace>, entries: ReadonlyMap<string, EmbeddedFace>): void {
  for (const [name, face] of entries) {
    const existing = target.get(name);
    if (existing && !existing.bytes.equals(face.bytes)) throw new FontAssetError('Conflicting snapshots for SVG font ' + name + '.');
    if (!existing) target.set(name, face);
  }
}

export function collectRegisteredSvgFonts(roots: Iterable<Element>): { fonts: Map<string, EmbeddedFace>; notices: string[] } {
  const fonts = new Map<string, EmbeddedFace>();
  const notices = new Set<string>();
  for (const root of roots) {
    const resources = registeredSvgFonts(root);
    mergeRegisteredSvgFonts(fonts, resources);
    for (const notice of registeredSvgFontNotices(root, resources)) notices.add(notice);
  }
  return { fonts, notices: [...notices] };
}

/** The raster engine accepts font file paths. Give each render its own
 * directory and remove it even when rasterization or font loading fails. */
export function withRegisteredFontFiles<T>(input: string | ReadonlyMap<string, EmbeddedFace>, render: (files: string[]) => T): T {
  if (typeof input === 'string' && !/InkstickFont[0-9a-f]{24}/.test(input)) return render([]);
  const faces = typeof input === 'string' ? registeredSvgFonts(readStaticSvg(input)) : input;
  if (!faces.size) return render([]);
  const directory = mkdtempSync(join(tmpdir(), 'inkstick-fonts-'));
  try {
    const files = [...faces.entries()].map(([name, { bytes, kind }]) => {
      const file = join(directory, name + '.' + kind);
      writeFileSync(file, bytes, { mode: 0o600 });
      return file;
    });
    return render(files);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
