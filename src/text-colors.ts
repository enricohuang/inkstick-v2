import { colorHex, normalizeColor } from './colors.js';
import type { BackgroundPaint, LinearGradient } from './model.js';

const directions: Record<string, LinearGradient['direction']> = {
  '|': 'horizontal', '-': 'vertical', '/': 'diagonal-down', '\\': 'diagonal-up',
};

type BackgroundValue = { paint: BackgroundPaint; stopOffsets?: [number, number] } | { message: string; offset: number };

function colorToken(value: string): string | undefined {
  return normalizeColor(/^[0-9a-f]+$/i.test(value) ? '#' + value : value);
}

/** PlantUML “Choosing colors”, Color gradient, defines four separators
 * between stop tokens. A skin parameter also accepts a hash on the second
 * stop. Keep offsets while decoding values so includes retain diagnostics.
 * https://plantuml.com/color */
export function backgroundValue(value: string, literalHex: boolean): BackgroundValue {
  const simple = colorToken(value);
  if (simple) return { paint: literalHex ? colorHex(simple)! : simple };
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
