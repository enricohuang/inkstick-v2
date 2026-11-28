import type { TimingTrack, TimingValue } from '../model.js';
import { timingIntervals, timingStateLabel, timingValueAt, type TimingInterval } from '../timing.js';
import type { DrawingSurface } from './canvas.js';
import { escapeXml, wrapMeasured, type TextMetrics } from './text.js';

type RibbonMode = Extract<TimingTrack['mode'], 'concise' | 'rectangle'>;
interface RibbonValue { state: TimingValue; width: number; }
const ribbonLineHeight = 18;
interface RibbonCell {
  state: TimingValue;
  x: number;
  width: number;
  lines: string[];
  prelude?: true;
  terminal?: true;
  instant?: number;
}

export interface TimingRibbonPlan {
  mode: RibbonMode;
  intervals: TimingInterval[];
  automaticWidth: number;
  prelude?: TimingValue;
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
  const labelWidth = (state: TimingValue) => typeof state === 'string' ? Math.min(260,
    Math.max(0, ...timingStateLabel(track, state).split(/\r\n?|\n/).map(line => text.measure(line, 14))) + 32) : 32;
  const intervals = timingIntervals(track, duration, start);
  const automaticWidth = intervals.reduce((width, interval) => typeof interval.state === 'string'
    ? Math.max(width, labelWidth(interval.state) * duration / (interval.to - interval.from)) : width, 0);
  const terminal = track.changes.at(-1);
  const snapshot = duration === 0 ? timingValueAt(track, start) : undefined;
  return {
    mode: track.mode, intervals, automaticWidth, prelude: track.prelude?.state,
    ...(snapshot === undefined ? {} : { instant: { state: snapshot, width: labelWidth(snapshot) } }),
    ...(duration > 0 && terminal?.at === end && typeof terminal.state === 'string'
      ? { terminal: { state: terminal.state, width: labelWidth(terminal.state) } } : {}),
  };
}

export function measureTimingRibbon(plan: TimingRibbonPlan, track: TimingTrack,
  projection: { start: number; width: number; preludeX: number; preludeWidth: number; xAt: (at: number) => number },
  text: TextMetrics,
): TimingRibbonLayout {
  const { start, width, preludeX, preludeWidth, xAt } = projection;
  const cells: RibbonCell[] = [];
  const add = (state: TimingValue, x: number, width: number, extra?: Partial<RibbonCell>) => {
    const lines = typeof state === 'string' ? wrapMeasured(timingStateLabel(track, state), Math.max(8, width - 20), text, 14) : [];
    cells.push({ state, x, width, lines, ...extra });
  };
  if (plan.prelude !== undefined) add(plan.prelude, preludeX, preludeWidth, { prelude: true });
  for (const span of plan.intervals) add(span.state, xAt(span.from), xAt(span.to) - xAt(span.from));
  if (plan.instant) add(plan.instant.state, xAt(start), width, { instant: start });
  // The value at the final coordinate is an instant. Its caption
  // may extend past the plot but does not add a canonical interval.
  if (plan.terminal) add(plan.terminal.state, xAt(start) + width, plan.terminal.width, { terminal: true });
  const height = cells.reduce((maximum, cell) => Math.max(maximum, cell.lines.length * ribbonLineHeight + 16), 40);
  return { mode: plan.mode, height, cells };
}

export function paintTimingRibbon(canvas: DrawingSurface, layout: TimingRibbonLayout, center: number, key: string): void {
  const top = center - layout.height / 2, bottom = center + layout.height / 2;
  for (const [index, { state, x, width, lines, terminal, prelude, instant }] of layout.cells.entries()) {
    const id = key + ':ribbon:' + index, right = x + width;
    if (typeof state !== 'string') {
      if (state.kind === 'gap') canvas.line([{ x, y: center }, { x: right, y: center }], id, true);
      continue;
    }
    const detail = (terminal ? ' data-timing-terminal="true"' : '') + (prelude ? ' data-timing-prelude="true"' : '') +
      (instant === undefined ? '' : ' data-timing-instant="' + instant + '"');
    canvas.group('data-timing-span="' + index + '" data-state="' + escapeXml(state) + '" data-timing-shape="' + layout.mode + '"' + detail, () => {
      if (layout.mode === 'rectangle') canvas.rectangle(x, top, width, layout.height, id);
      else {
        const notch = Math.min(8, width / 4);
        canvas.outline([{ x, y: center }, { x: x + notch, y: top }, { x: right - notch, y: top },
          { x: right, y: center }, { x: right - notch, y: bottom }, { x: x + notch, y: bottom }], id);
      }
      lines.forEach((line, row) => canvas.text(line, x + width / 2, center + (row - lines.length / 2) * ribbonLineHeight, 14));
    });
  }
}
