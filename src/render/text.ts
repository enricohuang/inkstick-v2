import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkit';

export const fontPath = new URL('../../assets/fonts/Kalam-Regular.ttf', import.meta.url);
export const FONT_SIZE = 17;
export const LINE_HEIGHT = 26;

export interface TextMetrics {
  readonly family: string;
  readonly embeddedFont: string;
  measure(value: string, size?: number): number;
  baseline(size: number): number;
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

export function wrapMeasured(value: string, width: number, text: TextMetrics, size = FONT_SIZE): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const result: string[] = [];
  for (const paragraph of value.split(/\r\n|\r|\n/)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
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

let inkstickText: TextMetrics | undefined;

export function inkstickTextMetrics(): TextMetrics {
  if (inkstickText) return inkstickText;
  const bytes = readFileSync(fontPath);
  const font = create(bytes) as Font;
  return inkstickText = {
    family: 'Kalam',
    embeddedFont: bytes.toString('base64'),
    measure(value, size = FONT_SIZE) {
      const run = font.layout(xmlVisibleText(value));
      const advance = run.positions.reduce((width, position) => width + position.xAdvance, 0);
      return advance * size / font.unitsPerEm;
    },
    baseline: size => size,
  };
}
