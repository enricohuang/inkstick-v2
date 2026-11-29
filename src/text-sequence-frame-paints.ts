import type { FrameStyle } from './model.js';
import { readActivationPaint, readSequenceBackground, type SequencePaintIssue } from './text-sequence-paints.js';

type PaintSlot = 'style' | 'headerStyle';
type FramePaints = {
  options: Partial<Record<PaintSlot, FrameStyle>>;
  origins: Partial<Record<PaintSlot, number>>;
  caption: number;
} | { issue: SequencePaintIssue };

const separators = /[-|/\\]/;
const gradientHint = 'Use a CSS color or hex shorthand; gradients use #red-blue, #red|blue, #red/blue or #red\\blue.';

/** PlantUML Sequence, “Color a group message”. An attached swatch
 * belongs to the tab, and a separate swatch belongs to the body.
 * Full-width partitions support the color guide's gradient tokens. An
 * ordinary frame can retain a spaced gradient-shaped token as a caption.
 * https://plantuml.com/sequence-diagram
 * https://plantuml.com/color */
export function readSequenceFramePaints(source: string, opcodeEnd: number, partition: boolean): FramePaints {
  const options: Partial<Record<PaintSlot, FrameStyle>> = {};
  const origins: Partial<Record<PaintSlot, number>> = {};
  const nextToken = (column: number) => source.length - source.slice(column).trimStart().length;
  let column = opcodeEnd;
  const read = (slot: PaintSlot, token: string): SequencePaintIssue | undefined => {
    let style: FrameStyle;
    if (partition) {
      const parsed = readSequenceBackground(token, column);
      if ('code' in parsed) return parsed;
      style = { background: parsed.paint, fill: 'solid' };
    } else {
      const parsed = readActivationPaint(token, 0)!;
      if ('code' in parsed) return { ...parsed, column: column + parsed.column };
      if (parsed.end !== token.length) return {
        code: 'text-unsupported', column, message: `Background color "${token.slice(0, 80)}" is not implemented.`,
        hint: gradientHint,
      };
      style = { background: parsed.color, fill: 'solid' };
    }
    options[slot] = style;
    origins[slot] = column;
    column += token.length;
    return undefined;
  };

  if (source[column] === '#') {
    const issue = read('headerStyle', source.slice(column).match(/^\S+/)![0]);
    if (issue) return { issue };
  }
  column = nextToken(column);
  if (source[column] === '#') {
    const body = source.slice(column).match(/^\S+/)![0];
    if (partition || !separators.test(body)) {
      const issue = read('style', body);
      if (issue) return { issue };
    }
  }
  return { options, origins, caption: nextToken(column) };
}
