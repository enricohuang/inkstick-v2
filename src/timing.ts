import type { FrameStyle, TimingDiagram, TimingTrack, TimingValue } from './model.js';

export interface TimingInterval {
  from: number;
  to: number;
  state: TimingValue;
  style?: FrameStyle;
}

export function timingWindow(diagram: Pick<TimingDiagram, 'startTime' | 'duration'>): { from: number; to: number } {
  const from = diagram.startTime ?? 0;
  return { from, to: from + diagram.duration };
}

/** UML 2.5.1 §17.11.1.1 locates a change at an instant on a linear time axis. */
export function timingValueAt(track: TimingTrack, at: number): TimingValue {
  let state = track.initial;
  for (const change of track.changes) {
    if (change.at > at) break;
    state = change.state;
  }
  return state;
}

/** Intervals have positive duration. A snapshot still has a value at its instant. */
export function timingIntervals(track: TimingTrack, duration: number, startTime = 0): TimingInterval[] {
  const intervals: TimingInterval[] = [];
  const end = startTime + duration;
  let from = startTime;
  let state = track.initial;
  let style = track.initialStyle;
  for (const change of track.changes) {
    if (from < change.at) intervals.push({ from, to: change.at, state, ...(style && { style }) });
    from = change.at;
    state = change.state;
    style = change.style;
  }
  if (from < end) intervals.push({ from, to: end, state, ...(style && { style }) });
  return intervals;
}

export function timingStateLabel(track: TimingTrack, state: string): string {
  return track.stateLabels && Object.hasOwn(track.stateLabels, state) ? track.stateLabels[state]! : state;
}

export function timingValueStates(value: TimingValue): readonly string[] {
  if (typeof value === 'string') return [value];
  return value.kind === 'ambiguous' ? value.states : [];
}

export function timingValueLabel(value: TimingValue, track?: TimingTrack): string {
  const display = (name: string) => track ? timingStateLabel(track, name) : name;
  if (typeof value === 'string') return display(value);
  return value.kind === 'ambiguous' ? value.label ?? value.states.map(display).join(', ') : '';
}
