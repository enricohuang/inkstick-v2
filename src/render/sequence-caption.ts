import type { Message, MessageLabelAlignment, TextAlignment, TextStyle } from '../model.js';
import { measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { measureCaptionRows, type TextMetrics } from './text.js';

/** Keep below captions beyond both occurrences, including slanted shafts
 * and self loops. The “With newpage” view keeps the gap when rows move.
 * https://plantuml.com/sequence-diagram */
export function sequenceMessageCaptionTop(sendY: number, captionHeight: number,
  position?: Message['labelPosition'], receiveY = sendY): number {
  return position === 'below' ? Math.max(sendY, receiveY) + 5 : sendY - captionHeight - 5;
}

/** Source and target select sides of the measured shaft. UML 2.5.1
 * §§17.4.3.2–17.4.3.3 keep their roles even when the shaft points left.
 * A self-message uses the direction of its outgoing leg.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function sequenceMessageCaptionPlacement(placement: MessageLabelAlignment, from: number, opposite: number): TextAlignment {
  if (placement === 'source') return from <= opposite ? 'left' : 'right';
  if (placement === 'target') return from <= opposite ? 'right' : 'left';
  return placement;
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
