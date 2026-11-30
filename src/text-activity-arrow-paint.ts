import { colorHex } from './colors.js';
import type { SourceLocation } from './diagnostics.js';
import type { ArrowShaft, DiagramEdge } from './model.js';

export const activityArrowGap = /^skinparam(?:locked)?\s+colorarrowseparationspace(?:\s+(.*))?$/i;
export const activityPaintedArrow = /^-\[([^\[\]]*)\]->\s*(.*)$/d;
export const activityLinkPaint = /^link\s+(#\S+)$/id;

export type ActivityArrowPaint = {
  style: NonNullable<DiagramEdge['style']>;
  origins: Record<string, SourceLocation>;
};

type ReadIssue = { message: string; hint: string; offset: number; code: 'text-syntax' };
const optionName = /^(?:#[a-z0-9]+|dashed|dotted|bold|hidden|plain|thickness=-?\d+)$/i;

/** PlantUML Activity Beta “Arrows” and “Multiple colored arrow” use
 * commas within a shaft and semicolons between shafts. Unrecognized
 * tokens leave the complete bracketed expression as literal action
 * text. Recognized color and width tokens retain their diagnostics.
 * https://plantuml.com/activity-diagram-beta */
export function readActivityArrowPaint(body: string, start: SourceLocation, strict = false): ActivityArrowPaint | ReadIssue | undefined {
  const space = strict ? body.search(/\s/) : -1;
  if (space >= 0) return { code: 'text-syntax', offset: space,
    message: 'Spaces select a literal activity action instead of styled arrow options.',
    hint: 'Omit spaces inside the repeat arrow brackets.' };
  const shafts = body.split(';').map(layer => layer.split(','));
  if (!strict && shafts.some(layer => layer.some(token => !optionName.test(token)))) return;
  if (shafts.length > 32) return { code: 'text-syntax', offset: 0,
    message: 'Parallel arrows exceed the 32-shaft limit.', hint: 'Use at most 32 shafts for one relationship.' };
  const origins: ActivityArrowPaint['origins'] = {};
  const paints: ArrowShaft[] = [];
  let offset = 0;
  for (const [index, layer] of shafts.entries()) {
    const paint: ArrowShaft = {};
    const prefix = shafts.length === 1 ? '' : 'parallel.shafts.' + index + '.';
    for (const raw of layer) {
      const token = raw.toLowerCase();
      const at = { ...start, column: start.column + offset };
      if (!optionName.test(raw)) return { code: 'text-syntax', offset,
        message: raw ? `Unknown repeat arrow option "${raw}".` : 'An arrow style option cannot be empty.',
        hint: 'Use a color, dashed, dotted, bold, or hidden. Separate shafts with semicolons.' };
      if (token === 'plain') return { code: 'text-syntax', offset,
        message: 'Modern activity arrows do not accept plain.',
        hint: 'Use an undecorated -> arrow, or canonical style.line="solid".' };
      if (token.startsWith('thickness=')) return { code: 'text-syntax', offset,
        message: 'Modern activity arrows do not accept integer thickness options.',
        hint: 'Use JSON/builders with style.width for line widths. Decimal or spaced width-like text is a literal activity caption.' };
      if (token === 'hidden') {
        paint.hidden = true;
        origins[prefix + 'hidden'] = at;
      } else if (token === 'dashed' || token === 'dotted' || token === 'bold') {
        paint.line = token;
        origins[prefix + 'line'] = at;
      } else {
        const color = colorHex(raw);
        if (!color) return { code: 'text-syntax', offset, message: 'Unknown arrow color ' + JSON.stringify(raw) + '.',
          hint: 'Use a CSS color name or an RGB/RGBA hex literal.' };
        paint.color = color;
        origins[prefix + 'color'] = at;
      }
      offset += raw.length + 1;
    }
    paints.push(paint);
  }
  if (paints.length === 1) return { style: paints[0]!, origins };
  return { style: { parallel: { shafts: paints, gap: 0 } }, origins: { parallel: start, ...origins } };
}
