import { wideCodePoints } from './terminal-width-data.js';

export const maxTerminalColumns = 4096;
export const maxTerminalRows = 20_000;
export const maxTerminalCells = 4_000_000;

const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const invisibleWidth = /[\p{Mark}\p{Default_Ignorable_Code_Point}]/u;
const emojiCluster = /\p{Emoji_Presentation}|\uFE0F|\u20E3|\p{Extended_Pictographic}.*\u200D/u;

function hasWideProperty(character: string): boolean {
  const point = character.codePointAt(0)!;
  let start = 0;
  let end = wideCodePoints.length;
  while (start < end) {
    const index = (start + end) >>> 1;
    const [low, high] = wideCodePoints[index]!;
    if (point < low) end = index;
    else if (point > high) start = index + 1;
    else return true;
  }
  return false;
}

export function* terminalGraphemes(text: string): Generator<{ text: string; width: 0 | 1 | 2 }> {
  // UAX #29 (Unicode 17.0.0) §3.1.1 defines extended grapheme boundaries.
  // A cluster occupies one span even when it contains several code points.
  for (const { segment } of graphemeSegmenter.segment(text)) {
    const visible = Array.from(segment).filter(character => !invisibleWidth.test(character));
    if (!visible.length) yield { text: segment, width: 0 };
    else yield { text: segment, width: emojiCluster.test(segment) || visible.some(hasWideProperty) ? 2 : 1 };
  }
}

/** Count cells using Western ambiguous-width policy, UAX #11 §§4.2 and 6.2. */
export function terminalWidth(text: string): number {
  let width = 0;
  for (const cluster of terminalGraphemes(text)) width += cluster.width;
  return width;
}

export function terminalCaption(value: string): string {
  // Measure the exact visible replacement used at paint time so escape
  // sequences cannot execute and tabs cannot silently shift the following text.
  return value.replaceAll('\t', '    ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '�');
}
