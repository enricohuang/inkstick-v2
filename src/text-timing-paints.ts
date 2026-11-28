import { colorHex } from './colors.js';
import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { FrameStyle, TimingTrack, TimingValue } from './model.js';
import { backgroundValue } from './text-colors.js';

const qualifier = /^(?:(back|header|text)|(line)(?:\.(bold|dashed|dotted))?)$/i;
const quotedValue = /^"(?:[^"\\]|\\.)*"/;
const colorWord = /^[a-z0-9]+(?:[-|/\\][a-z0-9]+)?$/i;
const atOffset = (at: SourceLocation, offset: number): SourceLocation => ({ ...at, column: at.column + offset });

export const isTimingPaintProperty = (value: string) => qualifier.test(value);

export function splitTimingValuePaint(raw: string): { token?: string; tail: string; offset: number } {
  const token = raw.startsWith('"') ? quotedValue.exec(raw)?.[0] : raw.split('#', 1)[0]!.trimEnd();
  const tail = raw.slice(token?.length ?? 0).trimStart();
  return { token, tail, offset: raw.length - tail.length };
}

type ParsedPaint = { style?: FrameStyle; warnings: Diagnostic[] } | { error: Diagnostic };

/** PlantUML Timing, “Adding color”. Ribbon cells consume their fill and
 * line paint. A robust uncertainty band consumes its fill only. Other
 * interval source colors are acknowledged with a diagnostic.
 * https://plantuml.com/timing-diagram#adding-color */
export function readTimingIntervalPaint(
  suffix: string, at: SourceLocation, mode: TimingTrack['mode'], state: TimingValue, path: string,
): ParsedPaint {
  const warnings: Diagnostic[] = [];
  if (!suffix) return { warnings };
  const hint = 'Use a starting color or semicolon properties such as #back:pink;line:teal.';
  const span = (offset: number, length: number) => ({ location: atOffset(at, offset), endLocation: atOffset(at, offset + length) });
  const refuse = (message: string, offset = 0, length = suffix.length) => ({
    error: { severity: 'error' as const, code: 'text-syntax', path: '$', message, hint, ...span(offset, length) },
  });
  const warn = (message: string, offset = 0, length = suffix.length) => {
    warnings.push({ severity: 'warning', code: 'timing-paint-ignored', path, message, hint, ...span(offset, length) });
  };
  if (!/^#[^\s]+$/.test(suffix)) return refuse('Malformed timing interval color.');
  let background: FrameStyle['background'];
  let color: FrameStyle['color'];
  let strokeGradient: FrameStyle['strokeGradient'];
  let offset = 1;
  for (const [index, part] of suffix.slice(1).split(';').entries()) {
    const partOffset = offset;
    offset += part.length + 1;
    if (!part) return refuse('Inline paint has an empty clause.', partOffset, 1);
    const colon = part.indexOf(':');
    const descriptor = colon < 0 ? part : part.slice(0, colon);
    const bare = index === 0 && colon < 0 && !descriptor.includes('.');
    const key = bare ? undefined : qualifier.exec(descriptor);
    if (!bare && !key) return refuse('Invalid inline paint clause "' + part + '".', partOffset, part.length);
    const role = bare ? 'back' : (key![1] ?? key![2])!.toLowerCase();
    const spelling = bare ? part : colon >= 0 ? part.slice(colon + 1) : undefined;
    if (spelling === undefined && !key?.[3]) return refuse('Inline paint requires a color value.', partOffset, part.length);
    const colorOffset = partOffset + (bare ? 0 : colon + 1);
    if (spelling !== undefined && !bare && !colorWord.test(spelling))
      return refuse('Malformed timing paint property color.', colorOffset, Math.max(1, spelling.length));
    let paint: FrameStyle['background'];
    if (spelling !== undefined) {
      const parsed = backgroundValue(spelling, !bare);
      if ('message' in parsed) {
        if (bare) return refuse('Unknown timing interval background color.', 0, part.length + 1);
        warn('Unknown timing interval property colors reset that property to its native default.', colorOffset, spelling.length);
      } else {
        paint = parsed.paint;
        if (!bare && typeof paint === 'object') paint = { ...paint, from: colorHex(paint.from)!, to: colorHex(paint.to)! };
      }
    }
    if (key?.[3]) warn('Timing interval line modifiers have no native paint effect.', partOffset, part.length);
    if (spelling === undefined) continue;
    if (role === 'back') background = paint;
    else if (role === 'line') {
      color = typeof paint === 'object' ? paint.from : paint === undefined ? undefined : colorHex(paint);
      strokeGradient = typeof paint === 'object' ? paint : undefined;
    } else warn('Timing interval text/header properties have no native caption or header paint effect.', partOffset, part.length);
  }
  const ribbon = mode === 'concise' || mode === 'rectangle';
  const uncertainty = mode === 'robust' && typeof state === 'object' && state.kind === 'ambiguous';
  if (!ribbon && !uncertainty) {
    warn('This signal mode ignores interval color suffixes in native source.');
    return { warnings };
  }
  if (uncertainty && color) warn('Robust uncertainty bands consume the background and ignore interval line colors.');
  const style: FrameStyle = {
    ...(background !== undefined && { background }), ...(uncertainty && background !== undefined && { fill: 'solid' }),
    ...(ribbon && color !== undefined && { color }), ...(ribbon && strokeGradient && { strokeGradient }),
  };
  return { warnings, ...(Object.keys(style).length && { style }) };
}
