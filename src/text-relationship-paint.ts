import { colorHex } from './colors.js';
import type { SourceLocation } from './diagnostics.js';
import type { DiagramEdge } from './model.js';

type InlinePaint = Pick<NonNullable<DiagramEdge['style']>, 'color' | 'line' | 'text'>;
type PaintField = 'color' | 'line' | 'text.color';
type PaintWarning = { message: string; hint: string; location: SourceLocation };
type PaintResult = {
  style: InlinePaint;
  origins: Partial<Record<PaintField, SourceLocation>>;
  warnings: PaintWarning[];
};

const property = /^(?:(back|header|text)|(line)(?:\.(bold|dashed|dotted))?)$/i;

/** PlantUML Class “Change relation (linking or arrow) color and style
 * (inline style)”. The suffix has separate scalar inks for the line
 * and caption. Keep each property at its authored clause or value.
 * https://plantuml.com/class-diagram */
export function readRelationshipPaint(value: string, start: SourceLocation): PaintResult | { issue: PaintWarning } {
  const at = (offset: number): SourceLocation => ({ ...start, column: start.column + offset });
  const refuse = (message: string, hint: string, offset: number) => ({ issue: { message, hint, location: at(offset) } });
  const style: InlinePaint = {};
  const origins: PaintResult['origins'] = {};
  const warnings: PaintWarning[] = [];
  let offset = 1;
  for (const [index, clause] of value.slice(1).split(';').entries()) {
    const clauseAt = offset;
    offset += clause.length + 1;
    const colon = clause.indexOf(':');
    const descriptor = colon === -1 ? clause : clause.slice(0, colon);
    if (index === 0 && colon === -1 && !clause.includes('.')) {
      const color = colorHex('#' + clause);
      if (!color) return refuse('Unknown inline relationship color.', 'Use a CSS color name, hex value or line:/text: property.', clauseAt);
      style.color = color;
      origins.color = at(clauseAt);
      continue;
    }
    const key = property.exec(descriptor);
    if (!key) return refuse('Invalid inline paint clause ' + JSON.stringify(clause) + '.',
      'Use a starting color, back/header/line/text:COLOR, or line.bold/dashed/dotted.', clauseAt);
    const role = (key[1] ?? key[2])!.toLowerCase();
    const line = key[3]?.toLowerCase() as InlinePaint['line'];
    if (line) {
      style.line = line;
      origins.line = at(clauseAt);
    }
    if (colon === -1) {
      if (!line) return refuse('Invalid inline paint clause ' + JSON.stringify(clause) + '.',
        'Use a starting color, back/header/line/text:COLOR, or line.bold/dashed/dotted.', clauseAt);
      continue;
    }
    const colorAt = clauseAt + colon + 1;
    const token = clause.slice(colon + 1);
    if (!/^#?[a-z0-9]+$/i.test(token)) return refuse('Malformed inline relationship color.',
      'Use a CSS color name or RGB/RGBA hex value, with no spaces in the semicolon paint expression.', colorAt);
    const color = colorHex(token) ?? colorHex('#' + token);
    if (!color) {
      warnings.push({ message: 'Unknown inline color ' + JSON.stringify(token) + ' has no paint effect.',
        hint: 'Use a CSS color name or RGB/RGBA hex value; native inline unknown colors are accepted no-ops.', location: at(colorAt) });
    }
    if (role === 'line' && color) {
      style.color = color;
      origins.color = at(colorAt);
    } else if (role === 'text' && color) {
      style.text = { color };
      origins['text.color'] = at(colorAt);
    } else if (role === 'back' || role === 'header') {
      warnings.push({ message: 'Inline relationship ' + role + ' paint has no fill surface.',
        hint: 'Use node backgrounds or a note for a filled caption; native relationship back/header properties are accepted no-ops.',
        location: at(clauseAt) });
    }
  }
  return { style, origins, warnings };
}
