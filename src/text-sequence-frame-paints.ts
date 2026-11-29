import type { FrameStyle } from './model.js';
import { backgroundValue } from './text-colors.js';
import { readActivationPaint } from './text-sequence-paints.js';

type PaintSlot = 'style' | 'headerStyle';
interface PaintIssue {
  code: 'text-syntax' | 'text-unsupported';
  column: number;
  message: string;
  hint: string;
}

type FramePaints = {
  options: Partial<Record<PaintSlot, FrameStyle>>;
  origins: Partial<Record<PaintSlot, number>>;
  caption: number;
} | { issue: PaintIssue };

const separators = /[-|/\\]/;
const gradientHint = 'Use a CSS color or hex shorthand; gradients use #red-blue, #red|blue, #red/blue or #red\\blue.';

function partitionPaint(token: string, column: number): FrameStyle | PaintIssue {
  const separator = token.search(separators);
  const secondHash = token.indexOf('#', 1);
  if (separator >= 0 && secondHash > separator) return {
    code: 'text-syntax', column: column + secondHash,
    message: 'Use one leading # and no spaces inside this gradient.', hint: gradientHint,
  };
  const parsed = backgroundValue(token, true);
  if ('paint' in parsed) return { background: parsed.paint, fill: 'solid' };
  const unknownColor = parsed.message.startsWith('Unknown style color');
  const unsupported = unknownColor || parsed.message.startsWith('Unknown gradient color') || token.startsWith('#?');
  return {
    code: unsupported ? 'text-unsupported' : 'text-syntax', column: column + parsed.offset,
    message: unknownColor ? `Background color "${token.slice(0, 80)}" is not implemented.` : parsed.message,
    hint: gradientHint,
  };
}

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
  const read = (slot: PaintSlot, token: string): PaintIssue | undefined => {
    let style: FrameStyle;
    if (partition) {
      const parsed = partitionPaint(token, column);
      if ('code' in parsed) return parsed;
      style = parsed;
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
