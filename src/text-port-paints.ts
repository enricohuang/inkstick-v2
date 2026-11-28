import { colorHex } from './colors.js';
import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { Style } from './model.js';
import { backgroundValue } from './text-colors.js';

type PortPaint = Pick<Style, 'background' | 'color' | 'strokeGradient'>;
type PaintIssue = Required<Pick<Diagnostic, 'code' | 'message' | 'hint' | 'location'>>;
type InlinePortPaint = {
  style?: PortPaint;
  warnings: Diagnostic[];
  origins: Partial<Record<keyof PortPaint, SourceLocation>>;
};

const property = /^(?:(back|text)|(line)(?:\.(bold|dashed|dotted))?)$/i;
const qualifiedColor = /^[a-z0-9]{3,}(?:[-|/\\][a-z0-9]{3,})?$/i;

/** PlantUML Deployment “Port [port, portin, portout]” and Colors
 * “Color gradient”. Inline box paints select the fill and outline.
 * Keep the fixed square stroke and caption on their own style paths.
 * https://plantuml.com/deployment-diagram#port-port-portin-portout
 * https://plantuml.com/color */
export function readInlinePortPaint(value: string, start: SourceLocation): InlinePortPaint | { issue: PaintIssue } {
  const at = (offset: number): SourceLocation => ({ ...start, column: start.column + offset });
  const hint = 'Use #COLOR or #back:COLOR;line:COLOR with one leading #.';
  const refuse = (message: string, offset: number, code = 'text-syntax') => ({ issue: { code, hint, message, location: at(offset) } });
  const warnings: Diagnostic[] = [];
  const warn = (message: string, offset: number) => warnings.push({
    severity: 'warning', code: 'text-port-paint-noop', path: '$', message, hint, location: at(offset),
  });
  const paint = /^\S+/.exec(value)![0];
  if (paint === '#') return refuse('Expected a node paint expression after #.', 0);
  const clauses = paint.slice(1).split(';');
  const style: PortPaint = {};
  const origins: InlinePortPaint['origins'] = {};
  let offset = 1;
  for (const [index, clause] of clauses.entries()) {
    const clauseAt = offset;
    offset += clause.length + 1;
    if (!clause) return refuse('Inline paint has an empty clause.', clauseAt);
    const colon = clause.indexOf(':');
    const descriptor = colon < 0 ? clause : clause.slice(0, colon);
    const bare = index === 0 && colon < 0 && !descriptor.includes('.');
    if (bare) {
      const additionalHash = clause.indexOf('#');
      if (additionalHash >= 0 && /[-|/\\]/.test(clause))
        return refuse('Use one leading # and no spaces inside this gradient.', clauseAt + additionalHash);
      const parsed = backgroundValue(paint.slice(0, clause.length + 1), false);
      if ('message' in parsed) {
        if (parsed.message.startsWith('Unknown style color')) return refuse('This background color is not implemented.', 0, 'text-unsupported');
        return refuse(parsed.message, parsed.offset);
      }
      style.background = parsed.paint;
      origins.background = at(clauses.length === 1 ? 0 : clauseAt);
      continue;
    }
    const key = property.exec(descriptor);
    if (!key) return refuse(`Invalid inline paint clause "${clause}".`, clauseAt);
    const colorAt = clauseAt + colon + 1;
    const role = (key[1] ?? key[2])!.toLowerCase();
    if (colon >= 0) {
      const token = clause.slice(colon + 1);
      if (!qualifiedColor.test(token)) return refuse('Malformed inline node color.', colorAt);
      const parsed = backgroundValue(token, true);
      if ('message' in parsed) warn(`Unknown inline node color "${token}" resets this paint property.`, colorAt);
      const paint = 'paint' in parsed ? parsed.paint : undefined;
      const color = typeof paint === 'object' ? { ...paint, from: colorHex(paint.from)!, to: colorHex(paint.to)! } : paint;
      if (role === 'back') {
        if (color !== undefined) style.background = color;
        else delete style.background;
        origins.background = at(colorAt);
      } else if (role === 'line') {
        const gradient = typeof color === 'object' ? color : undefined;
        const literal = gradient ? colorHex(gradient.from) : color;
        if (typeof literal === 'string') style.color = literal;
        else delete style.color;
        if (gradient) {
          style.strokeGradient = gradient;
          origins.strokeGradient = at(colorAt);
        } else {
          delete style.strokeGradient;
        }
        origins.color = at(colorAt);
      } else if (color !== undefined) warn('Inline port text paint has no native effect.', colorAt);
    } else if (!key[3]) return refuse('Inline paint requires a color value.', clauseAt);
    if (key[3]) warn('Inline port line modifiers have no native effect.', clauseAt);
  }
  const rest = value.slice(paint.length).trimStart();
  if (rest) return refuse(`Unexpected text "${rest}".`, value.length - rest.length);
  return { ...(Object.keys(style).length && { style }), warnings, origins };
}
