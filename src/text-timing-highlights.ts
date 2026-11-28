import { colorHex } from './colors.js';
import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { TimingHighlight } from './model.js';
import { backgroundValue } from './text-colors.js';
import type { SourceMap } from './text-source.js';
import { structuralDisplay } from './text-structural-ends.js';
import type { TextTimingCoordinates } from './text-timing-coordinates.js';

interface Refusal { message: string; hint: string; code: string; location: SourceLocation }
type Paint = NonNullable<TimingHighlight['style']>;
type SourceHighlight = { highlight: TimingHighlight; diagnostics: Diagnostic[] };
const range = /^highlight\s+(\S+)\s+to\s+(\S+)(?:\s+(.*))?$/di;
const property = /^(back|line|header|text)(?:\.(bold|dashed|dotted))?$/i;
const hint = 'Write highlight FROM to TO with an optional color and : caption.';

/** PlantUML Timing, “Highlighted period”. Both endpoints resolve against
 * the active cursor. Highlights observe times without creating ruler ticks.
 * https://plantuml.com/timing-diagram#highlighted-period */
export function readTimingHighlight(
  value: string, at: SourceLocation, coordinates: TextTimingCoordinates, map: SourceMap, index: number,
): SourceHighlight | Refusal | undefined {
  if (!/^highlight(?:\s|$)/i.test(value) || /^highlight\s+(?:is|has)(?:\s|$)/i.test(value)) return undefined;
  const match = range.exec(value);
  const refuse = (message: string, location = at): Refusal => ({ message, hint, code: 'text-syntax', location });
  if (!match) return refuse('Malformed timing highlight.');
  const path = 'highlights.' + index;
  const fromAt = shifted(at, match.indices![1]![0]), toAt = shifted(at, match.indices![2]![0]);
  const from = coordinates.resolve(match[1]!, fromAt);
  if (typeof from !== 'number') return { ...from, location: fromAt };
  const to = coordinates.resolve(match[2]!, toAt);
  if (typeof to !== 'number') return { ...to, location: toAt };
  const diagnostics: Diagnostic[] = [];
  const warn = (code: string, message: string, location = at) => {
    diagnostics.push({ severity: 'warning', code, message, path, location });
  };
  const highlight: TimingHighlight = { from: Math.min(from, to), to: Math.max(from, to), label: '' };
  const suffix = match[3] ?? '';
  const suffixAt = shifted(at, match.indices![3]?.[0] ?? value.length);
  let captionStart = suffix.startsWith(':') ? 1 : undefined;
  if (suffix.startsWith('#')) {
    const split = highlightPaintCaption(suffix);
    if (split.propertyAdjacent) return refuse('A highlight property paint needs a separated caption colon.', shifted(suffixAt, split.end));
    const style = highlightPaint(suffix.slice(1, split.end).trimEnd(), shifted(suffixAt, 1), (message, location) =>
      warn('timing-paint-ignored', message, location));
    if ('message' in style) return style;
    if (Object.keys(style).length) highlight.style = style;
    if (split.end < suffix.length) captionStart = split.end + 1;
  } else if (suffix && captionStart === undefined) {
    return refuse('Malformed highlight suffix.', suffixAt);
  }
  map[path] = at;
  map[path + '.from'] = fromAt;
  map[path + '.to'] = toAt;
  if (captionStart !== undefined) {
    const raw = suffix.slice(captionStart).trimStart();
    const caption = structuralDisplay(raw, shifted(suffixAt, suffix.length - raw.length));
    highlight.label = caption.text;
    map[path + '.label'] = caption.location;
    caption.rows.forEach((row, i) => { map[path + '.label.$display.' + i] = row; });
  }
  if (from > to) warn('timing-highlight-order', 'The reversed highlight endpoints were put in chronological order.');
  if (from === to) warn('text-native-render-failure', 'PlantUML cannot draw this instant highlight. Inkstick displays its boundary and caption.');
  coordinates.observe(from, fromAt);
  coordinates.observe(to, toAt);
  return { highlight, diagnostics };
}

function highlightPaintCaption(suffix: string): { end: number; propertyAdjacent: boolean } {
  let start = 1;
  let hasProperty = false;
  for (let index = start; index < suffix.length; index++) {
    if (suffix[index] === ';') start = index + 1;
    if (suffix[index] !== ':') continue;
    if (property.test(suffix.slice(start, index))) {
      hasProperty = true;
      continue;
    }
    return { end: index, propertyAdjacent: hasProperty && !/\s/.test(suffix[index - 1]!) };
  }
  return { end: suffix.length, propertyAdjacent: false };
}

function highlightPaint(value: string, at: SourceLocation,
  warn: (message: string, at: SourceLocation) => void,
): Paint | Refusal {
  const style: Paint = {};
  let column = 0;
  for (const part of value.split(';')) {
    const location = shifted(at, column);
    column += part.length + 1;
    const colon = part.indexOf(':');
    const field = colon === -1 ? undefined : property.exec(part.slice(0, colon));
    if (colon >= 0 && !field)
      return { code: 'text-syntax', message: 'Malformed highlight suffix.', hint, location };
    if (!part && colon === -1) continue;
    const name = field?.[1]?.toLowerCase();
    const valueAt = shifted(location, colon + 1);
    const paint = backgroundValue(part.slice(colon + 1), Boolean(field));
    if ('message' in paint) {
      if (name === 'back') delete style.background;
      else if (name === 'line') delete style.color;
      if (field) {
        warn('Unknown timing interval property colors reset that property to its native default.', valueAt);
        continue;
      }
      return { code: 'text-syntax', message: 'Unknown timing interval background color.', hint, location: shifted(valueAt, -1) };
    }
    if (field?.[2]) warn('Highlight line modifiers have no native dash or width effect.', location);
    if (name === undefined || name === 'back') style.background = paint.paint;
    else if (name === 'line') {
      style.color = colorHex(typeof paint.paint === 'string' ? paint.paint : paint.paint.from)!;
      if (typeof paint.paint !== 'string') warn('Native highlight boundaries use only the first gradient color.', valueAt);
    } else warn('Highlight text/header paint properties have no native caption or header effect.', location);
  }
  return style;
}

const shifted = (location: SourceLocation, offset: number): SourceLocation => ({ ...location, column: location.column + offset });
