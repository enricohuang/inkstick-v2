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
 * PlantUML Deployment “Bracketed arrow style” documents mixed layers.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/deployment-diagram */
export function readGraphArrowOptions(arrow: string, dialect: 'graph' | 'description' | 'classic-activity'):
  { shape: string; paint: ArrowPaint; offsets: Partial<Record<keyof ArrowPaint, number>>; rankOffset?: number; nodeOffset?: number } | ArrowOptionIssue | undefined {
  const opening = arrow.indexOf('[');
  if (opening < 0) return;
  const close = arrow.indexOf(']', opening + 1);
  const legacy = dialect === 'classic-activity';
  const body = arrow.slice(opening + 1, close);
  const layer = body.indexOf(';');
  const layered = layer !== -1;
  if (layered && dialect !== 'description') return { code: 'text-unsupported', offset: opening + 1 + (legacy ? 0 : layer),
    message: legacy ? 'Classic Activity arrow options describe one shaft.'
      : 'Semicolon arrow expressions are outside this structural source dialect.',
    hint: 'Native class/object/state source rejects this form. Use one color, or JSON/builders with style.parallel.' };
  const paint: ArrowPaint = {};
  const offsets: Partial<Record<keyof ArrowPaint, number>> = {};
  const duplicate = (field: keyof ArrowPaint, offset: number): ArrowOptionIssue | undefined =>
    legacy && offsets[field] !== undefined ? { code: 'text-syntax', offset,
      message: 'The classic arrow has more than one ' + field + ' option.',
      hint: 'Specify each pen property once in the arrow options.' } : undefined;
  let cursor = opening + 1;
  let rankOffset: number | undefined;
  let nodeOffset: number | undefined;
  if (!body.trim()) return { code: 'text-syntax', offset: cursor,
    message: 'Arrow style options cannot be empty.', hint: 'Use a color, line style, hidden or thickness=N.' };
  // The compact description reader selects the first color and the
  // final shared pen fields from bracket layers on one route.
  const parts = body.split(layered ? /[;,]/ : ',');
  const positionalOptions = parts.some(part => /^(?:norank\b|rank$|node$|none$)/i.test(part.trim()));
  for (const raw of parts) {
    const token = raw.trim();
    const offset = cursor + raw.length - raw.trimStart().length;
    cursor += raw.length + 1;
    if ((legacy || layered || positionalOptions) && !token) return { code: 'text-syntax', offset,
      message: 'Arrow style options cannot be empty.', hint: 'Use a color, line style, hidden or thickness=N.' };
    // PlantUML Layout Engines and Options, “norank”, controls placement.
    // Keep the final option's location and the independent shaft paint.
    // https://plantuml.com/layout-engines
    if (/^norank$/i.test(token)) {
      if (raw !== token) return { code: 'text-syntax', offset,
        message: 'The norank arrow option must not contain surrounding spaces.',
        hint: 'Write [norank] or [#red,norank] without spaces.' };
      rankOffset = offset;
    } else if (/^(?:norank\b|rank$)/i.test(token)) {
      return { code: 'text-syntax', offset, message: 'Malformed ranking arrow option.',
        hint: 'Use the single option norank. Omit it to retain normal ranking.' };
    } else if (/^node$/i.test(token)) {
      // PlantUML State, “Edge Label Style”. Preserve placement and
      // its written origin separately from the pen and rank options.
      // https://plantuml.com/state-diagram
      nodeOffset = offset;
    } else if (/^none$/i.test(token)) {
      return { code: 'text-syntax', offset, message: 'The inline caption option is node.',
        hint: 'Omit it to use the sheet setting, or set stateDiagramEdgeLabelStyle none for adjacent captions.' };
    } else if (Object.hasOwn(lineStyles, token)) {
      const conflict = duplicate('line', offset);
      if (conflict) return conflict;
      paint.line = lineStyles[token]!;
      offsets.line = offset;
    } else if (token === 'hidden') {
      const conflict = duplicate('hidden', offset);
      if (conflict) return conflict;
      paint.hidden = true;
      offsets.hidden = offset;
    } else if (token.startsWith(legacy ? 'thickness' : 'thickness=')) {
      const conflict = duplicate('width', offset);
      if (conflict) return conflict;
      const value = legacy ? /^thickness\s*=\s*(\d+)$/.exec(token)?.[1] : token.slice('thickness='.length);
      const width = Number(value);
      if (!value || !/^\d+$/.test(value) || width === 0 || (legacy ? !Number.isSafeInteger(width) : !Number.isFinite(width))) return { code: 'text-syntax', offset,
        message: 'Arrow thickness must be a positive integer.',
        hint: 'Write thickness=2; fractional widths are available through JSON/builders.' };
      paint.width = width;
      offsets.width = offset;
    } else if (token.startsWith('#')) {
      const conflict = duplicate('color', offset);
      if (conflict) return conflict;
      if (layered && paint.color !== undefined) continue;
      const known = colorHex(token);
      if (!/^#[a-z0-9]+$/i.test(token) || ((legacy || layered) && known === undefined)) return { code: 'text-syntax', offset,
        message: 'Unknown arrow color ' + JSON.stringify(token) + '.', hint: 'Use a CSS color name or an RGB/RGBA hex literal.' };
      paint.color = known ?? '#ffffff';
      offsets.color = offset;
    } else {
      return { code: 'text-unsupported', offset,
        message: 'Arrow style ' + JSON.stringify(token) + ' is not implemented.',
        hint: 'Use #color, dashed, dotted, bold, plain, hidden or thickness=N.' };
    }
  }
  return { shape: arrow.slice(0, opening) + arrow.slice(close + 1), paint, offsets, rankOffset, nodeOffset };
}
