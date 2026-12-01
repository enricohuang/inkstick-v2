import type { TextFormat } from '../model.js';
import { cellWidth, terminalLines, terminalTextMetrics } from './terminal-canvas.js';
import { terminalWidth } from './terminal-width.js';
import type { TextMetrics } from './text.js';

const base = 0x2800;
const latin = '⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵';
const numbers = '⠚⠁⠃⠉⠙⠑⠋⠛⠓⠊';
const punctuation = new Map(Object.entries({ '-': '⠤', ':': '⠒', ';': '⠆', ',': '⠄', '.': '⠦', '!': '⠖', '?': '⠦', '(': '⠶', ')': '⠶' }));

/** Unicode 16.0 §21.1.1 encodes the dots. Native diagram captions use
 * uncased Latin and the matching digit cells without number prefixes.
 * Each unsupported UTF-16 unit gets a visible six-dot replacement.
 * https://www.unicode.org/versions/Unicode16.0.0/core-spec/chapter-21/ */
export function braillePattern(text: string): string {
  let result = '';
  for (let index = 0; index < text.length; index++) {
    const value = text[index]!;
    const code = text.charCodeAt(index);
    if (code >= base && code <= base + 255 || /\s/.test(value)) result += value;
    else if (code >= 48 && code <= 57) result += numbers[code - 48];
    else if (code >= 65 && code <= 90) result += latin[code - 65];
    else if (code >= 97 && code <= 122) result += latin[code - 97];
    else result += punctuation.get(value) ?? '⠿';
  }
  return result;
}

export function brailleCaptionLines(value: string, format: TextFormat): string[] {
  return terminalLines(value, format).map(braillePattern);
}

export function brailleTextMetrics(format: TextFormat): TextMetrics {
  const lines = (value: string) => brailleCaptionLines(value, format);
  return {
    ...terminalTextMetrics(format),
    family: 'braille cells',
    forFormat: brailleTextMetrics,
    authoredLines: lines,
    measure: value => Math.max(0, ...lines(value).map(terminalWidth)) * cellWidth,
  };
}
