import type { FrameStyle, TimingDiagram, TimingTrack, TimingValue } from './model.js';

export interface TimingInterval {
  from: number;
  to: number;
  state: TimingValue;
  style?: FrameStyle;
}

export const maxClockPeriods = 2000;
export interface ClockCyclePoint { at: number; state: 'low' | 'high'; }
export interface ClockCycleView { paths: ClockCyclePoint[][]; repeated?: number; }

/** PlantUML Timing, “Defining a timing diagram”, depicts authored clock
 * cycles as strokes with an onset. A raw pulse may extend past its cycle.
 * Its strokes remain usable when periodic sampling has no defined phase.
 * https://plantuml.com/timing-diagram#defining-a-timing-diagram */
export function clockCycleView(track: TimingTrack, endTime: number): ClockCycleView {
  const { period, pulse = period / 2, offset = 0 } = track.clock!;
  const paths: ClockCyclePoint[][] = [];
  if (offset !== 0) paths.push([{ at: 0, state: 'low' }, { at: Math.min(offset, endTime), state: 'low' }]);
  for (let at = offset, cycle = 0; at <= endTime; at += period, cycle++) {
    if (cycle === maxClockPeriods) throw new RangeError('Cycle view exceeds 2000 periods. Use the measured clock envelope.');
    const highEnd = Math.min(at + pulse, endTime);
    const path: ClockCyclePoint[] = [{ at, state: 'low' }, { at, state: 'high' }, { at: highEnd, state: 'high' }];
    paths.push(path);
    if (at + pulse >= endTime) break;
    path.push({ at: highEnd, state: 'low' }, { at: Math.min(at + period, endTime), state: 'low' });
    if (period === 0) return { paths, repeated: 1000 };
  }
  return { paths };
}

/** PlantUML Timing, “Binary and Clock”, defines period, pulse and offset.
 * The canonical periodic phase is half-open so a falling boundary
 * has one exact value. https://plantuml.com/timing-diagram#binary-and-clock */
export function clockValueAt(track: TimingTrack, at: number): 'low' | 'high' {
  const clock = track.clock!;
  const { period, pulse = period / 2, offset = 0, startsAt } = clock;
  if (period === 0 || pulse > period) throw new RangeError('A raw clock cycle view has no defined periodic phase.');
  if (startsAt !== undefined && at < startsAt) return 'low';
  if (pulse === 0) return 'low';
  if (pulse === period) return 'high';
  const remainder = (at - offset) % period;
  const phase = remainder < 0 ? remainder + period : remainder;
  return phase < pulse ? 'high' : 'low';
}

export function clockCycleBounds(track: TimingTrack, duration: number, startTime = 0): {
  first: number; last: number; periods: number;
} {
  const { period, offset = 0, startsAt = startTime } = track.clock!;
  const activeStart = Math.max(startTime, startsAt);
  const end = startTime + duration;
  if (activeStart > end) return { first: 0, last: 0, periods: 0 };
  const first = Math.floor((activeStart - offset) / period);
  const last = Math.ceil((end - offset) / period);
  const periods = last - first;
  if (![first, last, periods].every(Number.isSafeInteger))
    throw new RangeError('Clock phase exceeds exact cycle arithmetic.');
  return { first, last, periods };
}

export function clockNeedsEnvelope(track: TimingTrack, duration: number, startTime = 0): boolean {
  if (track.mode !== 'clock') return false;
  const { period, pulse = period / 2, view, offset = 0 } = track.clock!;
  // The raw path includes the stroke at its closing coordinate.
  if (view === 'cycles') return period > 0 && Math.max(0, startTime + duration + 1 - offset) / period >= maxClockPeriods;
  if (duration === 0) return false;
  return pulse > 0 && pulse < period && clockCycleBounds(track, duration, startTime).periods > maxClockPeriods;
}

export interface TimingWindow { from: number; to: number; duration: number; }
export function timingWindow(diagram: Pick<TimingDiagram, 'startTime' | 'duration'>): TimingWindow {
  const from = diagram.startTime ?? 0;
  return { from, to: from + diagram.duration, duration: diagram.duration };
}

/** UML 2.5.1 §17.11.1.1 uses a linear time axis. PlantUML Timing,
 * “Declaring element or participant”, interpolates analog setpoints.
 * Hidden endpoints keep the trace discontinuous. https://plantuml.com/timing-diagram */
export function timingValueAt(track: TimingTrack, at: number, startTime = 0): TimingValue {
  if (track.mode === 'clock') {
    const { period, pulse = period / 2, startsAt, offset = 0 } = track.clock!;
    if (period === 0 || pulse > period) return at < (startsAt ?? offset) ? 'low' : { kind: 'ambiguous', states: ['low', 'high'] };
    return clockValueAt(track, at);
  }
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
  if (duration === 0) return [];
  if (track.mode === 'clock') return periodicClockIntervals(track, duration, startTime);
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

function periodicClockIntervals(track: TimingTrack, duration: number, start: number): TimingInterval[] {
  const { period, pulse = period / 2, offset = 0, startsAt = start } = track.clock!;
  const end = start + duration;
  const active = Math.min(end, Math.max(start, startsAt));
  const intervals: TimingInterval[] = active > start ? [{ from: start, to: active, state: 'low' }] : [];
  if (active === end) return intervals;
  if (period === 0 || pulse > period) {
    intervals.push({ from: active, to: end, state: { kind: 'ambiguous', states: ['low', 'high'] } });
    return intervals;
  }
  if (pulse === 0 || pulse === period) {
    intervals.push({ from: active, to: end, state: pulse ? 'high' : 'low' });
    return intervals;
  }
  const { first, last, periods } = clockCycleBounds(track, duration, start);
  if (periods > maxClockPeriods)
    throw new RangeError('Clock exceeds 2000 periods. Query values directly or use the renderer’s dense-clock envelope.');
  const boundaries = new Set([active, end]);
  for (let cycle = first; cycle <= last; cycle++) {
    const startOfCycle = offset + cycle * period;
    for (const at of [startOfCycle, startOfCycle + pulse]) {
      if (at > active && at < end) boundaries.add(at);
    }
  }
  const times = [...boundaries].sort((a, b) => a - b);
  for (let index = 1; index < times.length; index++) {
    const from = times[index - 1]!, to = times[index]!;
    intervals.push({ from, to, state: clockValueAt(track, from / 2 + to / 2) });
  }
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
