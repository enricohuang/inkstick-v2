import { colorHex, normalizeColor } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, LinearGradient, StyleRule } from './model.js';
import type { SourceMap } from './text-source.js';

const declaration = /^skinparam\s+backgroundcolor(?:\s+(.*))?$/id;
const directions: Record<string, LinearGradient['direction']> = {
  '|': 'horizontal', '-': 'vertical', '/': 'diagonal-down', '\\': 'diagonal-up',
};

export const isPageBackgroundDirective = (statement: string): boolean => declaration.test(statement);

type BackgroundValue = { paint: BackgroundPaint; stopOffsets?: [number, number] } | { message: string; offset: number };

function colorToken(value: string): string | undefined {
  return normalizeColor(/^[0-9a-f]+$/i.test(value) ? '#' + value : value);
}

/** PlantUML “Choosing colors”, Color gradient, defines four separators
 * between stop tokens. A skin parameter also accepts a hash on the second
 * stop. Keep offsets while decoding values so includes retain diagnostics.
 * https://plantuml.com/color */
function backgroundValue(value: string): BackgroundValue {
  const simple = colorToken(value);
  if (simple) return { paint: colorHex(simple)! };
  if (value.startsWith('#?')) return { message: 'Conditional font colors require the shared style context.', offset: 0 };
  const start = value.startsWith('#') ? 1 : 0;
  const token = value.slice(start), split = token.search(/[-|/\\]/);
  if (split === -1) return { message: `Unknown style color ${value}.`, offset: 0 };
  const right = token.slice(split + 1);
  if (split === 0 || !right) return { message: 'A gradient needs two color stops.', offset: start + split };
  const extra = right.search(/[-|/\\]/);
  if (extra >= 0) return { message: 'A source gradient accepts exactly two color stops.', offset: start + split + 1 + extra };
  const left = token.slice(0, split);
  const offsets: [number, number] = [start, start + split + 1];
  const stops = [left, right];
  const colors: string[] = [];
  for (const [index, stop] of stops.entries()) {
    const offset = offsets[index]!;
    if (/\s/.test(stop)) return { message: 'Use one leading # and no spaces inside this gradient.', offset };
    const color = colorToken(stop);
    if (!color) {
      const label = stop.length > 80 ? stop.slice(0, 77) + '…' : stop;
      return { message: `Unknown gradient color ${label}.`, offset };
    }
    colors.push(color);
  }
  return { paint: { kind: 'linear-gradient', from: colors[0]!, to: colors[1]!, direction: directions[token[split]!]! },
    stopOffsets: offsets };
}

export class TextPageBackgrounds {
  readonly rules: StyleRule[] = [];
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap) {}

  read(statement: string, location: SourceLocation): boolean {
    const match = declaration.exec(statement);
    if (!match) return false;
    const value = match[1];
    const valueColumn = value ? match.indices![1]![0] : statement.length;
    const parsed = value ? backgroundValue(value)
      : { message: 'A skinparam property needs a value; blocks need separate closing lines.', offset: 0 };
    if ('message' in parsed) {
      this.error = withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', message: parsed.message,
        hint: 'Use a CSS color name or two color stops joined by -, |, / or \\.',
        location: { ...location, column: location.column + valueColumn + parsed.offset },
      }, this.lines);
      return true;
    }

    const path = `styleRules.${this.rules.length}`;
    this.rules.push({ selector: { target: 'page', cascade: 'source-order' }, style: { background: parsed.paint } });
    this.map[path] = location;
    this.map[path + '.style.background'] = { ...location, column: location.column + valueColumn };
    if (parsed.stopOffsets) {
      this.map[path + '.style.background.from'] = { ...location, column: location.column + valueColumn + parsed.stopOffsets[0] };
      this.map[path + '.style.background.to'] = { ...location, column: location.column + valueColumn + parsed.stopOffsets[1] };
    }
    return true;
  }
}
