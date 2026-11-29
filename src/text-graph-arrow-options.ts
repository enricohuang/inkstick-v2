import { colorHex } from './colors.js';
import type { DiagramEdge } from './model.js';

type ArrowPaint = Pick<NonNullable<DiagramEdge['style']>, 'color' | 'line' | 'width' | 'hidden'>;
type ArrowOptionIssue = { code: 'text-syntax' | 'text-unsupported'; offset: number; message: string; hint: string };

const lineStyles: Readonly<Record<string, ArrowPaint['line']>> = {
  dashed: 'dashed', dotted: 'dotted', bold: 'bold', plain: 'solid',
};

/** PlantUML Class diagrams, “Bracketed relations (linking or arrow) style”.
 * Decode appearance before the arrow is classified. The rightmost value
 * for a field owns its source span. Hidden ink keeps the route in layout.
 * https://plantuml.com/class-diagram */
export function readGraphArrowOptions(arrow: string):
  { shape: string; paint: ArrowPaint; offsets: Partial<Record<keyof ArrowPaint, number>> } | ArrowOptionIssue | undefined {
  const opening = arrow.indexOf('[');
  if (opening < 0) return;
  const close = arrow.indexOf(']', opening + 1);
  const body = arrow.slice(opening + 1, close);
  const paint: ArrowPaint = {};
  const offsets: Partial<Record<keyof ArrowPaint, number>> = {};
  let cursor = opening + 1;
  if (!body.trim()) return { code: 'text-syntax', offset: cursor,
    message: 'Arrow style options cannot be empty.', hint: 'Use a color, line style, hidden or thickness=N.' };
  for (const raw of body.split(',')) {
    const token = raw.trim();
    const offset = cursor + raw.length - raw.trimStart().length;
    cursor += raw.length + 1;
    if (Object.hasOwn(lineStyles, token)) {
      paint.line = lineStyles[token]!;
      offsets.line = offset;
    } else if (token === 'hidden') {
      paint.hidden = true;
      offsets.hidden = offset;
    } else if (token.startsWith('thickness=')) {
      const value = token.slice('thickness='.length);
      const width = Number(value);
      if (!/^\d+$/.test(value) || width === 0 || !Number.isFinite(width)) return { code: 'text-syntax', offset,
        message: 'Arrow thickness must be a positive integer.',
        hint: 'Write thickness=2; fractional widths are available through JSON/builders.' };
      paint.width = width;
      offsets.width = offset;
    } else if (token.startsWith('#')) {
      if (!/^#[a-z0-9]+$/i.test(token)) return { code: 'text-syntax', offset,
        message: 'Unknown arrow color ' + JSON.stringify(token) + '.', hint: 'Use a CSS color name or an RGB/RGBA hex literal.' };
      paint.color = colorHex(token) ?? '#ffffff';
      offsets.color = offset;
    } else {
      return { code: 'text-unsupported', offset,
        message: 'Arrow style ' + JSON.stringify(token) + ' is not implemented.',
        hint: 'Use #color, dashed, dotted, bold, plain, hidden or thickness=N.' };
    }
  }
  return { shape: arrow.slice(0, opening) + arrow.slice(close + 1), paint, offsets };
}
