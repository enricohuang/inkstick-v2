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

/** PlantUML Sequence, “Message text spans beyond the involved
 * participants”. Align against the measured route, then keep the full
 * caption inside the usable sheet. The route can stay compact.
 * https://plantuml.com/sequence-diagram */
export function sequenceSpanningCaptionStart(message: Message, from: number, opposite: number, width: number,
  defaultPlacement: MessageLabelAlignment | undefined, minimum: number): number {
  const placement = message.labelAlignment ?? message.style?.messageLabelAlignment ?? message.style?.text?.alignment ?? defaultPlacement;
  const leftLoop = message.from === message.to && message.selfLoopSide === 'left';
  const side = placement ? sequenceMessageCaptionPlacement(placement, from, opposite) : leftLoop ? 'right' : 'left';
  const left = Math.min(from, opposite), right = Math.max(from, opposite);
  return Math.max(minimum, side === 'right' ? right - 8 - width : side === 'center' ? (left + right - width) / 2 : left + 8);
}

export function measureSequenceCaption(value: string, width: number, text: TextMetrics, size: number,
  appearance?: TextStyle, allowBlocks = true): StyledCaptionRow[] {
  // The selected face controls wrapping and box measurement. An explicit
  // zero removes the wrap limit while keeping normal caption spacing.
  return appearance && !text.terminal
    ? measureStyledCaption(value, width, text, {
      size, ...appearance, ...(appearance.wrapWidth === 0 && { wrapWidth: Infinity }),
    }, {}, allowBlocks)
    : measureCaptionRows(value, width, text, size, undefined, allowBlocks);
}
