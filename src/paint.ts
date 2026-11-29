import { colorHex, normalizeColor } from './colors.js';
import type { BackgroundPaint, LinearGradient, TextColor } from './model.js';

export class PaintError extends Error {
  constructor(message: string, readonly offset = 0, readonly unsupported = false) {
    super(message);
  }
}

interface PaintOptions {
  allowStopHash?: boolean;
  allowBareHex?: boolean;
}

export interface DecodedPaint {
  paint: BackgroundPaint;
  stopOffsets?: [number, number];
}

const directions: Record<string, LinearGradient['direction']> = {
  '|': 'horizontal', '-': 'vertical', '/': 'diagonal-down', '\\': 'diagonal-up',
};

const withHexPrefix = (value: string): string => /^[0-9a-f]+$/i.test(value) ? '#' + value : value;

/** PlantUML “Choosing colors”, Color gradient, defines four separators.
 * The source reader permits bare full hex and a second hash. The public
 * decoder has explicit options for alternate stop spelling.
 * https://plantuml.com/color */
export function decodeBackgroundPaint(value: string, literal: boolean, options: PaintOptions): DecodedPaint | undefined {
  const token = options.allowBareHex ? withHexPrefix(value) : value;
  const simple = literal ? colorHex(token) : normalizeColor(token);
  if (simple) return { paint: simple };
  if (value.startsWith('#?')) throw new PaintError('Conditional font colors require the shared style context.', 0, true);

  const start = Number(value.startsWith('#'));
  const body = value.slice(start);
  const separator = body.search(/[-|/\\]/);
  if (separator < 0) return;
  const right = body.slice(separator + 1);
  if (!separator || !right) throw new PaintError('A gradient needs two color stops.', start + separator);
  const extra = right.search(/[-|/\\]/);
  if (extra >= 0) throw new PaintError('A source gradient accepts exactly two color stops.', start + separator + 1 + extra);

  const offsets: [number, number] = [start, start + separator + 1];
  const stops = [body.slice(0, separator), right].map((stop, index) => {
    const offset = offsets[index]!;
    if (/\s/.test(stop) || (stop.startsWith('#') && !options.allowStopHash))
      throw new PaintError('Use one leading # and no spaces inside this gradient.', offset);
    const color = normalizeColor(withHexPrefix(stop));
    if (!color) {
      const label = stop.length > 80 ? stop.slice(0, 77) + '…' : stop;
      throw new PaintError(`Unknown gradient color ${label}.`, offset, true);
    }
    return color;
  });
  return { paint: { kind: 'linear-gradient', from: stops[0]!, to: stops[1]!, direction: directions[body[separator]!]! },
    stopOffsets: offsets };
}

export function parseBackgroundPaint(value: string, literal = false, options: Pick<PaintOptions, 'allowStopHash'> = {}): BackgroundPaint | undefined {
  return decodeBackgroundPaint(value, literal, options)?.paint;
}

export function foregroundLiteral(value: string): string | undefined {
  return colorHex(value) ?? colorHex('#' + value);
}

/** PlantUML “Automatic Font Color” orders the light and dark branches.
 * A two-stop foreground uses its first stop. Preserve the canonical
 * branch values before the renderer knows the background.
 * https://plantuml.com/color */
export function parseTextColor(value: string): TextColor | undefined {
  const token = value.trim();
  const conditional = /^#?\?/.exec(token);
  if (conditional) {
    const [light, dark] = token.slice(conditional[0].length).split(':');
    if (dark === undefined) return '#ffffff';
    const a = foregroundLiteral(light!.trim());
    const b = foregroundLiteral(dark.trim());
    return a && b ? { kind: 'conditional-color', light: a, dark: b } : undefined;
  }
  if (token.startsWith('###')) return;
  if (/^none$/i.test(token)) return '#00000000';
  const literal = foregroundLiteral(token);
  if (literal) return literal;
  if (token.startsWith('##') && !/^transparent$/i.test(token.slice(2))) {
    const doubled = foregroundLiteral(token.slice(2));
    if (doubled) return doubled;
  }
  try {
    const paint = parseBackgroundPaint(token, false, { allowStopHash: true });
    return paint && colorHex(typeof paint === 'string' ? paint : paint.from);
  } catch (error) {
    if (!(error instanceof PaintError)) throw error;
    return;
  }
}
