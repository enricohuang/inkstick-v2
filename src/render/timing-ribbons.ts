import type { FrameStyle, Style, TimingTrack, TimingValue } from '../model.js';
import { mergeStyles } from '../style-merge.js';
import { timingIntervals, timingValueAt, timingValueLabel, type TimingInterval } from '../timing.js';
import type { DrawingSurface } from './canvas.js';
import { drawStyledCaption } from './styled-caption.js';
import { escapeXml, wrapMeasured, type TextMetrics } from './text.js';
import { measureTimingCaption, timingValueText, type TimingMeasuredCaption } from './timing-caption.js';

type RibbonMode = Extract<TimingTrack['mode'], 'concise' | 'rectangle'>;
interface RibbonValue { state: TimingValue; width: number; style?: Style; }
const ribbonLineHeight = 18;
interface RibbonCell {
  state: TimingValue;
  x: number;
  width: number;
  lines: string[];
  style?: Style;
  caption?: TimingMeasuredCaption;
  prelude?: true;
  terminal?: true;
  instant?: number;
}

export interface TimingRibbonPlan {
  mode: RibbonMode;
  intervals: TimingInterval[];
  automaticWidth: number;
  prelude?: TimingTrack['prelude'];
  instant?: RibbonValue;
  terminal?: RibbonValue;
}

export interface TimingRibbonLayout {
  mode: RibbonMode;
  height: number;
  cells: RibbonCell[];
}

/** PlantUML Timing, “Declaring element or participant” and “Hidden
 * state”. These tracks carry categorical cells on one band. Hidden
 * time reserves the same range as a visible cell, while a gap draws
 * a guide through the band. https://plantuml.com/timing-diagram */
export function planTimingRibbon(track: TimingTrack, duration: number, start: number, end: number,
  text: TextMetrics,
): TimingRibbonPlan | undefined {
  if (track.mode !== 'concise' && track.mode !== 'rectangle') return undefined;
  const label = (state: TimingValue) => timingValueLabel(state, track);
  const labelWidth = (state: TimingValue, local?: Style) => {
    const value = label(state);
    const style = text.terminal ? undefined : timingValueText(track, local);
    const width = style ? measureTimingCaption(value, 228, text, style).width
      : Math.max(0, ...value.split(/\r\n?|\n/).map(line => text.measure(line, 14)));
    return Math.min(260, width + 32);
  };
  const intervals = timingIntervals(track, duration, start);
  const automaticWidth = intervals.reduce((width, interval) => label(interval.state)
    ? Math.max(width, labelWidth(interval.state, interval.style) * duration / (interval.to - interval.from)) : width, 0);
  const terminal = track.changes.at(-1);
  const snapshot = duration === 0 ? timingValueAt(track, start) : undefined;
  const instantStyle = terminal ? terminal.style : track.initialStyle;
  return {
    mode: track.mode, intervals, automaticWidth, prelude: track.prelude,
    ...(snapshot === undefined ? {} : { instant: { state: snapshot, width: labelWidth(snapshot, instantStyle), style: instantStyle } }),
    ...(duration > 0 && terminal?.at === end && (typeof terminal.state === 'string' ||
      (typeof terminal.state === 'object' && terminal.state.kind === 'ambiguous'))
      ? { terminal: { state: terminal.state, width: labelWidth(terminal.state, terminal.style), style: terminal.style } } : {}),
  };
}

export function measureTimingRibbon(plan: TimingRibbonPlan, track: TimingTrack,
  projection: { start: number; end: number; width: number; preludeX: number; preludeWidth: number; xAt: (at: number) => number },
  text: TextMetrics,
): TimingRibbonLayout {
  const { start, end, width, preludeX, preludeWidth, xAt } = projection;
  const cells: RibbonCell[] = [];
  const add = (state: TimingValue, x: number, width: number, extra?: Partial<RibbonCell>) => {
    const label = timingValueLabel(state, track);
    const limit = Math.max(8, width - 20);
    const style = text.terminal ? undefined : timingValueText(track, extra?.style);
    const caption = style && measureTimingCaption(label, limit, text, style);
    const lines = caption ? caption.lines : label ? wrapMeasured(label, limit, text, 14) : [];
    cells.push({ state, x, width, lines, ...(caption && { caption }), ...extra });
  };
  if (plan.prelude) add(plan.prelude.state, preludeX, preludeWidth, { prelude: true, style: plan.prelude.style });
  for (const span of plan.intervals) add(span.state, xAt(span.from), xAt(span.to) - xAt(span.from), { style: span.style });
  if (plan.instant) add(plan.instant.state, xAt(start), Math.min(width, plan.instant.width), { instant: start, style: plan.instant.style });
  // The value at the final coordinate is an instant. Its caption
  // may extend past the plot but does not add a canonical interval.
  if (plan.terminal) add(plan.terminal.state, xAt(end), plan.terminal.width, { terminal: true, style: plan.terminal.style });
  const height = cells.reduce((maximum, cell) => Math.max(maximum, (cell.caption?.height ?? cell.lines.length * ribbonLineHeight) + 16), 40);
  return { mode: plan.mode, height, cells };
}

export function paintTimingRibbon(canvas: DrawingSurface, layout: TimingRibbonLayout, center: number, key: string, defaults?: FrameStyle): void {
  const top = center - layout.height / 2, bottom = center + layout.height / 2;
  for (const [index, { state, x, width, lines, style, caption, terminal, prelude, instant }] of layout.cells.entries()) {
    const id = key + ':ribbon:' + index, right = x + width;
    if (typeof state === 'number') continue;
    if (typeof state !== 'string' && state.kind !== 'ambiguous') {
      if (state.kind === 'gap') canvas.line([{ x, y: center }, { x: right, y: center }], id, true,
        defaults?.color === undefined ? undefined : { color: defaults.color });
      continue;
    }
    const ambiguity = typeof state === 'string' ? undefined : state;
    const cellPaint = mergeStyles([defaults, style]);
    const visualStyle: FrameStyle | undefined = ambiguity || cellPaint ? {
      ...(ambiguity && cellPaint?.fill !== 'solid' && { background: 'lightgray', fill: 'cross-hatch' }),
      ...cellPaint,
    } : undefined;
    const stateName = typeof state === 'string' ? state : state.states.join(', ');
    const detail = (terminal ? ' data-timing-terminal="true"' : '') + (prelude ? ' data-timing-prelude="true"' : '') +
      (instant === undefined ? '' : ' data-timing-instant="' + instant + '"') +
      (ambiguity ? ' data-timing-ambiguous="' + escapeXml(ambiguity.states.join(',')) + '"' : '');
    canvas.group('data-timing-span="' + index + '" data-state="' + escapeXml(stateName) + '" data-timing-shape="' + layout.mode + '"' + detail, () => {
      if (layout.mode === 'rectangle' && !visualStyle) canvas.rectangle(x, top, width, layout.height, id);
      else if (layout.mode === 'rectangle') canvas.outline([{ x, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x, y: bottom }], id, false, visualStyle);
      else {
        const notch = Math.min(8, width / 4);
        canvas.outline([{ x, y: center }, { x: x + notch, y: top }, { x: right - notch, y: top },
          { x: right, y: center }, { x: right - notch, y: bottom }, { x: x + notch, y: bottom }], id, false, visualStyle);
      }
      if (caption) {
        let y = center - caption.height / 2;
        for (const row of caption.rows) {
          drawStyledCaption(canvas, row, x, right, y, 'center', visualStyle?.background);
          y += row.height ?? ribbonLineHeight;
        }
      } else {
        lines.forEach((line, row) => canvas.text(line, x + width / 2, center + (row - lines.length / 2) * ribbonLineHeight, 14));
      }
    });
  }
}
