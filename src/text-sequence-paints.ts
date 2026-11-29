import { backgroundValue } from './text-colors.js';
import type { BackgroundPaint } from './model.js';

export interface SequencePaintIssue {
  code: 'text-syntax' | 'text-unsupported';
  column: number;
  message: string;
  hint: string;
}

const backgroundHint = 'Use a CSS color or hex shorthand; gradients use #red-blue, #red|blue, #red/blue or #red\\blue.';

// PlantUML “Color gradient”, https://plantuml.com/color. Participant
// heads and partition fills accept the same complete source color token.
export function readSequenceBackground(token: string, column: number):
  { paint: BackgroundPaint; stopOffsets?: [number, number] } | SequencePaintIssue {
  const separator = token.search(/[-|/\\]/);
  const secondHash = token.indexOf('#', 1);
  if (separator >= 0 && secondHash > separator) return {
    code: 'text-syntax', column: column + secondHash,
    message: 'Use one leading # and no spaces inside this gradient.', hint: backgroundHint,
  };
  const parsed = backgroundValue(token, true);
  if ('paint' in parsed) return parsed;
  const unknownColor = parsed.message.startsWith('Unknown style color');
  const unsupported = unknownColor || parsed.message.startsWith('Unknown gradient color') || token.startsWith('#?');
  return {
    code: unsupported ? 'text-unsupported' : 'text-syntax', column: column + parsed.offset,
    message: unknownColor ? `Background color "${token.slice(0, 80)}" is not implemented.` : parsed.message,
    hint: backgroundHint,
  };
}

/** PlantUML Sequence, “Lifeline Activation and Destruction”, applies
 * one literal fill to the opened span. “Choosing colors” documents named,
 * shorthand hexadecimal and alpha colors. Recognize gradient spelling
 * so diagnostics can point to a malformed stop or the activation fill.
 * https://plantuml.com/sequence-diagram
 * https://plantuml.com/color */
export function readActivationPaint(line: string, column: number):
  { color: string; end: number } | SequencePaintIssue | undefined {
  const token = /^#[^\s:]*/.exec(line.slice(column))?.[0];
  if (!token) return;
  const stopHash = token.indexOf('#', 1);
  const firstSeparator = token.search(/[-|/\\]/);
  if (firstSeparator >= 0 && stopHash > firstSeparator) return {
    code: 'text-syntax', column: column + stopHash,
    message: 'Use one leading # and no spaces inside this gradient.', hint: backgroundHint,
  };
  const parsed = backgroundValue(token, true);
  if ('message' in parsed) {
    if (/^#[a-z0-9]+$/i.test(token)) return {
      code: 'text-syntax', column, message: `Unknown sequence fill color ${JSON.stringify(token)}.`,
      hint: 'Use a CSS color name or a valid hexadecimal color.',
    };
    const unrecognized = parsed.message.startsWith('Unknown style color');
    const unsupported = unrecognized || parsed.message.startsWith('Unknown gradient color') || token.startsWith('#?');
    return {
      code: unsupported ? 'text-unsupported' : 'text-syntax', column: column + parsed.offset,
      message: unrecognized ? `Background color ${JSON.stringify(token)} is not implemented.` : parsed.message,
      hint: backgroundHint,
    };
  }
  if (typeof parsed.paint !== 'string') return {
    code: 'text-syntax', column, message: 'This sequence fill does not accept source gradients in the pinned native grammar.',
    hint: 'Use a single source color, or a gradient background in canonical JSON.',
  };
  return { color: parsed.paint, end: column + token.length };
}
