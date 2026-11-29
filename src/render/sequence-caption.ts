import type { Message, TextStyle } from '../model.js';
import { measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { measureCaptionRows, type TextMetrics } from './text.js';

/** Keep below captions beyond both occurrences, including slanted shafts
 * and self loops. The “With newpage” view keeps the gap when rows move.
 * https://plantuml.com/sequence-diagram */
export function sequenceMessageCaptionTop(sendY: number, captionHeight: number,
  position?: Message['labelPosition'], receiveY = sendY): number {
  return position === 'below' ? Math.max(sendY, receiveY) + 5 : sendY - captionHeight - 5;
}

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
