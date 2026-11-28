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

/** UML 2.5.1 §17.11.1.1 uses a linear time axis. PlantUML Timing,
 * “Declaring element or participant”, interpolates analog setpoints.
 * Hidden endpoints keep the trace discontinuous. https://plantuml.com/timing-diagram */
export function timingValueAt(track: TimingTrack, at: number, startTime = 0): TimingValue {
  let state = track.initial;
  let previous = startTime;
  for (const change of track.changes) {
    if (change.at > at) {
      if (track.mode === 'analog' && typeof state === 'number' && typeof change.state === 'number') {
        const fraction = (at - previous) / (change.at - previous);
        return state + (change.state - state) * fraction;
      }
      break;
    }
    state = change.state;
    previous = change.at;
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
  return typeof value === 'object' && value.kind === 'ambiguous' ? value.states : [];
}

export function timingValueLabel(value: TimingValue, track?: TimingTrack): string {
  const display = (name: string) => track ? timingStateLabel(track, name) : name;
  if (typeof value === 'string') return display(value);
  if (typeof value === 'number') return String(value);
  return value.kind === 'ambiguous' ? value.label ?? value.states.map(display).join(', ') : '';
}

export function analogRange(track: TimingTrack): { min: number; max: number } {
  if (track.range) return track.range;
  let min = 0, max = 0;
  for (const value of [track.initial, ...track.changes.map(change => change.state)]) {
    if (typeof value === 'number') {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return { min, max: min === max ? 1 : max };
}
