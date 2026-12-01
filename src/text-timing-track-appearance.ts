import type { SourceLocation } from './diagnostics.js';
import { backgroundValue } from './text-colors.js';

type Qualifier = { text: string; column: number; end: number; closed: boolean };
type Paint = { token: string; column: number; end: number };
type TimingTrackDecorations = ReturnType<typeof readTimingTrackDecorations>;

/** PlantUML Timing, “Declaring element or participant”, “Adding color”
 * and “Applying Colors to specific lines”. The display name is opaque.
 * Mask each decoration with its original width so the existing track
 * reader continues to report positions in the authored declaration.
 * https://plantuml.com/timing-diagram */
export function readTimingTrackDecorations(value: string) {
  const qualifiers: Qualifier[] = [], paints: Paint[] = [];
  const tokens = /"(?:\\.|[^"\\])*"|<<.*?(?:>>|$)|#[^\s<]*/gu;
  const statement = value.replace(tokens, (token: string, column: number) => {
    if (token.startsWith('"')) return token;
    const end = column + token.length;
    if (token.startsWith('#')) paints.push({ token, column, end });
    else {
      const closed = token.endsWith('>>');
      qualifiers.push({ text: token.slice(2, closed ? -2 : undefined).trim(), column, end, closed });
    }
    return ' '.repeat(token.length);
  }).trimEnd();
  return { statement, qualifiers, paints };
}

export function timingTrackDecorationsIssue(decorations: TimingTrackDecorations, mode: string) {
  const { statement, qualifiers, paints } = decorations;
  const firstPaint = paints[0];
  for (const qualifier of qualifiers) {
    if (!qualifier.closed) return { column: qualifier.column, message: 'Unclosed timing signal style class.',
      hint: 'Close the class name with >> in the track declaration.' };
    if (firstPaint && qualifier.column > firstPaint.column) return { column: qualifier.column,
      message: 'Signal classes must precede the declaration color.',
      hint: 'Move the class before the optional panel background.' };
    if (mode === 'clock' && statement.slice(qualifier.end).trim()) return { column: qualifier.column,
      message: 'Clock style classes follow the complete clock configuration.',
      hint: 'Move the class after the period, pulse and offset fields.' };
  }
  if (firstPaint && !['robust', 'concise', 'rectangle'].includes(mode)) return {
    column: firstPaint.column, message: 'This signal declaration does not accept an inline background color.',
    hint: 'Apply a track background in JSON or use a robust, concise or rectangle declaration.',
  };
  if (firstPaint && (paints.length > 1 || statement.slice(firstPaint.end).trim())) return {
    column: paints[1]?.column ?? firstPaint.column, message: 'A timing panel background follows the complete declaration.',
    hint: 'Use one color after the track alias and style class.',
  };
}

export function timingTrackBackground(paint: Paint, location: SourceLocation) {
  const result = backgroundValue(paint.token, false);
  if ('paint' in result) return result;
  const unknown = result.message.startsWith('Unknown style color');
  const unsupported = unknown || result.message.startsWith('Unknown gradient color') || paint.token.startsWith('#?');
  return {
    location: { ...location, column: location.column + paint.column + result.offset },
    code: unsupported ? 'text-unsupported' : 'text-syntax',
    message: unknown ? `Background color "${paint.token.slice(0, 80)}" is not implemented.` : result.message,
    hint: 'Use a CSS color, a hexadecimal color, or a two-stop gradient.',
  };
}
