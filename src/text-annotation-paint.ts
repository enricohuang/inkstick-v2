import { colorHex } from './colors.js';
import type { FrameStyle } from './model.js';
import { backgroundValue } from './text-colors.js';

export const annotationRoles = ['title', 'header', 'footer', 'caption', 'legend'] as const;
export type AnnotationRole = typeof annotationRoles[number];

export function annotationRole(name: string): name is AnnotationRole {
  return annotationRoles.some(role => role === name);
}

type PaintValue = { style: FrameStyle; warning?: string; stopOffsets?: [number, number] }
  | { error: 'syntax' | 'unsupported'; message: string; offset?: number };

function numericLength(raw: string): number | undefined {
  const token = raw.trim();
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?[fd]?$/i.test(token)) return Number(token.replace(/[fd]$/i, ''));
  if (/^[+-]?(?:Infinity|NaN)$/.test(token)) return Number(token);
  const hex = /^([+-]?)0x([a-f\d]*)(?:\.([a-f\d]*))?p([+-]?\d+)[fd]?$/i.exec(token);
  if (!hex || !(hex[2] || hex[3])) return undefined;
  const whole = Number.parseInt(hex[2] || '0', 16);
  const digits = hex[3] ?? '';
  const fraction = digits ? Number.parseInt(digits, 16) / (16 ** digits.length) : 0;
  return (hex[1] === '-' ? -1 : 1) * (whole + fraction) * (2 ** Number(hex[4]));
}

/** PlantUML “Style (or CSS like style)”, Available Properties, defines
 * LineStyle. The source dialect uses its first two lengths. Canonical
 * dash arrays retain the complete SVG pattern (SVG 2 §13.5.6).
 * https://plantuml.com/style-evolution
 * https://www.w3.org/TR/SVG2/painting.html#StrokeDashing */
function lineStyle(value: string): PaintValue {
  const named = value.toLowerCase();
  if (named === 'solid' || named === 'dashed' || named === 'dotted' || named === 'bold') return { style: { line: named } };
  return numericStrokePattern(value, 'LineStyle');
}

export function numericStrokePattern(value: string, property: 'LineStyle' | 'HyperlinkUnderlineStyle'): PaintValue {
  const lengths = value.split(value.includes(',') ? ',' : '-').filter(token => token.length > 0);
  const dash = lengths[0] === undefined ? undefined : numericLength(lengths[0]);
  const gap = lengths[1] === undefined ? dash : numericLength(lengths[1]);
  const solid = { style: { line: 'solid' as const }, warning: `This ${property} uses the native solid fallback.` };
  if (dash === undefined || gap === undefined) return solid;
  if (!Number.isFinite(dash) || !Number.isFinite(gap)) return { error: 'unsupported', message: 'This stroke pattern has a nonfinite length.' };
  if (gap < 0) return solid;
  return { style: dash === 0 ? { line: 'solid' } : { dash: [Math.abs(dash), gap] },
    ...(lengths.length > 2 && { warning: `${property} uses only the first two numeric lengths in the native source dialect.` }) };
}

export function annotationFramePaint(key: string, value: string): PaintValue | undefined {
  switch (key) {
    case 'backgroundcolor': {
      const result = backgroundValue(value, false);
      return 'message' in result ? { error: 'syntax', ...result }
        : { style: { background: result.paint }, stopOffsets: result.stopOffsets };
    }
    case 'linecolor': case 'bordercolor': case 'color': {
      if (/^#?\?/.test(value)) return { error: 'unsupported', message: 'Conditional stroke colors are admitted by native syntax but fail during rendering.' };
      if (!/[-|/\\]/.test(value)) {
        const color = colorHex(value);
        return color ? { style: { color } } : { error: 'syntax', message: `Unknown style color ${value.slice(0, 80)}.` };
      }
      const gradient = backgroundValue(value, false);
      if ('message' in gradient || typeof gradient.paint === 'string') return {
        style: { color: '#ffffff' }, warning: 'This stroke gradient uses the native white fallback because its two stops are invalid.',
      };
      return { style: { color: colorHex(gradient.paint.from)!, strokeGradient: gradient.paint }, stopOffsets: gradient.stopOffsets };
    }
    case 'linethickness': case 'borderthickness': case 'thickness': {
      const width = Math.abs(Number(value));
      return Number.isFinite(width) ? { style: { width } }
        : { error: 'unsupported', message: 'This line thickness produces nonfinite SVG strokes.' };
    }
    case 'linestyle':
      return lineStyle(value);
  }
}
