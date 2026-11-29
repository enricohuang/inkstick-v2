import type { BackgroundPaint } from './model.js';
import { decodeBackgroundPaint, PaintError } from './paint.js';

type BackgroundValue = { paint: BackgroundPaint; stopOffsets?: [number, number] } | { message: string; offset: number };

/** Compact source keeps physical stop positions and accepts optional
 * leading hashes. Decode once for all command-specific diagnostics. */
export function backgroundValue(value: string, literalHex: boolean): BackgroundValue {
  try {
    return decodeBackgroundPaint(value, literalHex, { allowStopHash: true, allowBareHex: true }) ??
      { message: `Unknown style color ${value}.`, offset: 0 };
  } catch (error) {
    if (!(error instanceof PaintError)) throw error;
    return { message: error.message, offset: error.offset };
  }
}
