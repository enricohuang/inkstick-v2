import type { TextStyle } from '../model.js';
import { measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { measureCaptionRows, type TextMetrics } from './text.js';

export function measureSequenceCaption(value: string, width: number, text: TextMetrics, size: number,
  appearance?: TextStyle): StyledCaptionRow[] {
  // The selected face controls wrapping and box measurement. An explicit
  // zero removes the wrap limit while keeping normal caption spacing.
  return appearance && !text.terminal
    ? measureStyledCaption(value, width, text, {
      size, ...appearance, ...(appearance.wrapWidth === 0 && { wrapWidth: Infinity }),
    }, {})
    : measureCaptionRows(value, width, text, size);
}
