import type { Style, TextStyle, TimingTrack } from '../model.js';
import { mergeStyles } from '../style-merge.js';
import { measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import type { TextMetrics } from './text.js';

export function measureTimingCaption(value: string, maximum: number, text: TextMetrics, style?: TextStyle, defaultSize = 14) {
  const rows = value ? measureStyledCaption(value, maximum, text, { size: defaultSize,
    ...(text.terminal ? {} : style) }, {}) : [];
  return { rows, lines: rows.map(row => row.text), ...styledCaptionExtent(rows) };
}

export type TimingMeasuredCaption = ReturnType<typeof measureTimingCaption>;

/** UML 2.5.1 §17.11.1.1 positions states or values along the vertical
 * dimension. These text defaults change their displayed captions. They
 * preserve the state keys and the exact interval and occurrence values.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function timingValueText(track: Pick<TimingTrack, 'style' | 'signalStyle'>, sample?: Style): TextStyle | undefined {
  return mergeStyles([track.style, track.signalStyle, sample])?.text;
}
