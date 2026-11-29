import { colorHex } from './colors.js';
import type { Message } from './model.js';

type ArrowPaint = Pick<NonNullable<Message['style']>, 'color' | 'line' | 'hidden'>;
type PaintField = keyof ArrowPaint;
type ArrowOptionIssue = { code: 'text-syntax' | 'text-unsupported'; offset: number; message: string; hint?: string };

/** PlantUML Sequence “Change arrow color” places options inside the shaft.
 * The two named dash options select the same native pen. Bold is accepted
 * by that dialect without changing the pen. Keep the authored offsets for
 * diagnostics and for the final option that owns a paint field.
 * https://plantuml.com/sequence-diagram */
export function readSequenceArrowOptions(body: string, start: number):
  { paint: ArrowPaint; offsets: Partial<Record<PaintField, number>>; bold: number[] } | ArrowOptionIssue {
  const paint: ArrowPaint = {};
  const offsets: Partial<Record<PaintField, number>> = {};
  const bold: number[] = [];
  let offset = start;
  for (const option of body.split(',')) {
    switch (option.toLowerCase()) {
      case 'dashed':
      case 'dotted':
        paint.line = 'dashed';
        offsets.line = offset;
        break;
      case 'hidden':
        paint.hidden = true;
        offsets.hidden = offset;
        break;
      case 'bold':
        bold.push(offset);
        break;
      default: {
        if (/^#.*[-|/\\]/.test(option)) return {
          code: 'text-unsupported', offset, message: `Color ${JSON.stringify(option)} is not implemented.`,
          hint: 'Use a CSS color name or #RGB, #RRGGBB, #RRGGBBAA, or one-digit gray. Gradients and extended style expressions are not implemented.',
        };
        if (!/^#[\da-z]+$/i.test(option)) return {
          code: 'text-syntax', offset,
          message: `Invalid sequence arrow option ${JSON.stringify(option)}. Use #color, dashed, dotted, hidden or bold.`,
        };
        const color = colorHex(option);
        if (!color) return { code: 'text-unsupported', offset, message: `Color ${JSON.stringify(option)} is not implemented.` };
        paint.color = color;
        offsets.color = offset;
      }
    }
    offset += option.length + 1;
  }
  return { paint, offsets, bold };
}
