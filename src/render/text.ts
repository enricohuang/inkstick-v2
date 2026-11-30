import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkit';
import { getVerticalOffset } from './vendor/excalidraw.js';
import type { TextFormat } from '../model.js';
import type { RichStyle } from '../rich-text.js';
import type { Sprites } from '../sprites.js';
import type { Images } from '../images.js';
import type { WidthMatcher } from '../text-widths.js';
import type { RichLayout } from './rich-layout.js';
import { positionTabRuns } from './text-tabs.js';
import type { CjkFont } from './cjk-fonts.js';
import type { PreparedSubdiagrams } from './subdiagrams.js';

export const fontPath = new URL('../../assets/fonts/Kalam-Regular.ttf', import.meta.url);
export const excalifontPath = new URL('../../assets/fonts/InkstickExcalifont-Regular.ttf', import.meta.url);
export const monoFontPath = new URL('../../assets/fonts/InkstickMono-Regular.ttf', import.meta.url);
export const FONT_SIZE = 17;
export const LINE_HEIGHT = 26;

export interface TextMetrics {
  readonly family: string;
  readonly embeddedFont: string;
  readonly terminal?: boolean;
  readonly widthSamples?: WidthMatcher;
  readonly cjkFallback?: boolean;
  readonly sprites?: Readonly<Sprites>;
  readonly images?: Readonly<Images>;
  readonly subdiagrams?: PreparedSubdiagrams;
  readonly registered?: {
    weight: number; italic: boolean; kind: 'ttf' | 'otf'; name: string; source?: string; notices: readonly string[];
  };
  knownFont?(name: string): boolean;
  resolveFont?(style: RichStyle): TextMetrics | undefined;
  hasGlyphs?(value: string): boolean;
  lineHeight?(size: number): number;
  measure(value: string, size?: number): number;
  baseline(size: number): number;
  authoredLines?(value: string, width: number, size: number, defaults?: RichStyle): string[];
  forFormat?(format: TextFormat): TextMetrics;
  richLine?(value: string, size: number, defaults?: RichStyle): RichLayout | undefined;
  richBlock?(value: string, size: number, defaults?: RichStyle, wrapWidth?: number): RichLayout | undefined;
}

export function textMetricsFor(text: TextMetrics, format?: TextFormat): TextMetrics {
  return format ? text.forFormat?.(format) ?? text : text;
}

export function xmlVisibleText(value: string): string {
  // XML 1.0 drops non-visible controls before both measurement and paint.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '');
}

export function escapeXml(value: string): string {
  return xmlVisibleText(value)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function wrapMeasured(value: string, width: number, text: TextMetrics, size = FONT_SIZE,
  trimTrailingSpace = true): string[] {
  if (text.authoredLines) return text.authoredLines(value, width, size);
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const result: string[] = [];
  for (const paragraph of value.split(/\r\n|\r|\n/)) {
    let line = '';
    const tabbed = paragraph.includes('\t');
    const plain = trimTrailingSpace ? paragraph.trim() : paragraph.trimStart();
    const words = tabbed ? paragraph.match(/\t|[^\s]+|[^\S\t]+/g)! : plain.split(/\s+/);
    let separator = '';
    for (const word of words) {
      if (word === '\t') {
        if (line && text.measure(line + word, size) > width) {
          result.push(line);
          line = '';
        }
        line += word;
        separator = '';
        continue;
      }
      if (tabbed && /^\s+$/.test(word)) {
        separator = ' ';
        continue;
      }
      const candidate = line ? line + (tabbed ? separator : ' ') + word : word;
      separator = '';
      if (text.measure(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) result.push(line);
      line = '';
      // Long identifiers still need to fit. Break at complete graphemes.
      for (const { segment } of segmenter.segment(word)) {
        if (line && text.measure(line + segment, size) > width) {
          result.push(line);
          line = '';
        }
        line += segment;
      }
    }
    result.push(line);
  }
  return result;
}

export interface CaptionRow {
  text: string;
  width?: number;
  height?: number;
  structured?: boolean;
}

export function captionRowsHeight(rows: readonly CaptionRow[]): number {
  return rows.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
}

export function measureCaptionRows(
  value: string, width: number, text: TextMetrics, size = FONT_SIZE,
  style?: RichStyle, allowBlocks = true,
): CaptionRow[] {
  const withLayout = (caption: string, layout: RichLayout | undefined, structured = false): CaptionRow => {
    if (!layout?.marked) return { text: caption };
    const height = layout.lines.reduce((sum, row) => sum + row.height, 0);
    return { text: caption, width: layout.width, ...(!layout.widthOnly && { height: Math.max(LINE_HEIGHT, height) }),
      ...(structured && { structured }) };
  };
  const block = allowBlocks ? text.richBlock?.(value, size, style) : undefined;
  if (block) return [withLayout(value, block, true)];
  return wrapMeasured(value, width, text, size).map(caption => withLayout(caption, text.richLine?.(caption, size, style)));
}

export function fontMetrics(font: Font, bytes: Buffer, family: string, baseline: (size: number) => number): TextMetrics {
  const measure = (value: string, size: number) => {
    const run = font.layout(xmlVisibleText(value));
    const advance = run.positions.reduce((width, position) => width + position.xAdvance, 0);
    return advance * size / font.unitsPerEm;
  };
  return {
    family,
    embeddedFont: bytes.toString('base64'),
    hasGlyphs: value => [...value].every(char => font.hasGlyphForCodePoint(char.codePointAt(0)!)),
    measure(value, size = FONT_SIZE) {
      if (!value.includes('\t')) return measure(value, size);
      return positionTabRuns(value, run => measure(run, size), measure(' ', size)).end;
    },
    baseline,
  };
}

function createTextMetrics(path: URL, family: string, baseline: (size: number) => number): TextMetrics {
  const bytes = readFileSync(path);
  return fontMetrics(create(bytes) as Font,bytes,family,baseline);
}

const cjkMetrics = new WeakMap<CjkFont, TextMetrics>();

export function cjkTextMetrics(resource: CjkFont): TextMetrics {
  const cached = cjkMetrics.get(resource);
  if (cached) return cached;
  const {font,bytes,family} = resource;
  const metrics = {
    ...fontMetrics(font,bytes,family,size=>font.ascent*size/font.unitsPerEm),
    lineHeight:(size: number) => (font.ascent-font.descent+Math.max(0,font.lineGap))*size/font.unitsPerEm,
  };
  cjkMetrics.set(resource,metrics);
  return metrics;
}

let inkstickText: TextMetrics | undefined;
let excalidrawText: TextMetrics | undefined;
let monoText: TextMetrics | undefined;

export function monoTextMetrics(): TextMetrics {
  return monoText ??= createTextMetrics(monoFontPath, 'Inkstick Mono', size => size);
}

export function inkstickTextMetrics(): TextMetrics {
  return inkstickText ??= createTextMetrics(fontPath, 'Kalam', size => size);
}

export function excalidrawTextMetrics(): TextMetrics {
  return excalidrawText ??= createTextMetrics(excalifontPath, 'Inkstick Excalifont', getVerticalOffset);
}
