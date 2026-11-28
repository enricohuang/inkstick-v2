import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { TimingTick } from './model.js';
import { normalizeTimingDate } from './timing-time.js';

const decimal = /(?:\d+(?:\.\d+)?|\.\d+)/.source;
const number = new RegExp('^[+-]?' + decimal + '$');
export const timingAnchor = /[\p{L}\p{N}_.]+/u.source;
export const timingTrackReference = /[\p{L}_][\p{L}\p{N}_.-]*/u.source;
export const timingTrackName = '(?:' + timingTrackReference + '|\\d+(?:\\.\\d+)?)';
const anchored = new RegExp('^:(' + timingAnchor + ')([+-]' + decimal + ')?$', 'u');
const elapsed = /^(\d+):(\d+):(\d+)$/;
const elapsedToken = /\d+:\d+:\d+(?:\.\d+)?/.source;
const civilDay = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const dateToken = /\d{4}\/\d{1,2}\/\d{1,2}/.source;
const clockCycle = new RegExp('^(' + timingTrackName + ')\\*(\\d+)$', 'u');
const cycleToken = timingTrackName + '\\*[+-]?' + decimal + '(?:[+-]\\d+)?';
const coordinatePrefix = new RegExp('^(?:' + dateToken + '|' + elapsedToken + '|' + cycleToken + '|:' +
  timingAnchor + '(?:[+-]' + decimal + ')?|[+-]?' + decimal + ')', 'u');

export function isTimingCoordinate(value: string): boolean {
  return timingCoordinatePrefix(value) === value;
}

export function timingCoordinatePrefix(value: string): string | undefined {
  return coordinatePrefix.exec(value)?.[0];
}

type CoordinateError = { code: 'text-syntax' | 'text-unsupported'; message: string; hint: string };
type RulerTick = { tick: TimingTick; at: SourceLocation };

/** PlantUML Timing, “Relative time”, “Anchor Points”, and “Participant
 * oriented”. Selection changes the target track. Numeric offsets still
 * share one cursor, even when the author switches to a different track.
 * https://plantuml.com/timing-diagram */
export class TextTimingCoordinates {
  cursor?: number;
  timeFormat?: 'clock' | 'date';
  readonly #anchors = new Map<string, number>();
  readonly #ticks = new Map<number, RulerTick>();
  readonly #authoredTicks = new Map<number, SourceLocation>();
  readonly #clocks = new Map<string, { period: number; at: SourceLocation }>();
  #earliest?: { value: number; at: SourceLocation };
  #latest = -Infinity;

  constructor(private readonly diagnostics: Diagnostic[]) {}

  resolve(token: string, at: SourceLocation, base = this.cursor ?? 0): number | CoordinateError {
    const reference = anchored.exec(token);
    const cycle = clockCycle.exec(token);
    const clock = elapsed.exec(token);
    const date = civilDay.exec(token);
    let time: number;
    if (date) {
      const year = Number(date[1]), month = Number(date[2]), day = Number(date[3]);
      // PlantUML Timing, “Using Time and Date”. Lower civil days to
      // UTC midnight and record a warning when calendar fields roll over.
      // https://plantuml.com/timing-diagram#using-time-and-date
      time = normalizeTimingDate(year, month, day);
      this.timeFormat = 'date';
      const observed = new Date(time * 1000);
      if (observed.getUTCFullYear() !== year || observed.getUTCMonth() + 1 !== month || observed.getUTCDate() !== day)
        this.diagnostics.push({ severity: 'warning', code: 'timing-date-normalized', path: '$', location: at,
          message: 'Calendar coordinate "' + token + '" normalized to ' + observed.toISOString().slice(0, 10) + '.',
          hint: 'Use an actual calendar day to avoid rollover.' });
    } else if (clock) {
      const hours = Number(clock[1]), minutes = Number(clock[2]), seconds = Number(clock[3]);
      time = hours * 3600 + minutes * 60 + seconds;
      this.timeFormat ??= 'clock';
      if (minutes > 59 || seconds > 59) this.diagnostics.push({
        severity: 'warning', code: 'timing-clock-normalized', path: '$', location: at,
        message: 'Clock coordinate "' + token + '" normalized to ' + time + ' elapsed seconds.',
        hint: 'Use minute and second values between 0 and 59 to avoid rollover.',
      });
    } else if (reference) {
      const anchor = this.#anchors.get(reference[1]!);
      if (anchor === undefined) return { code: 'text-syntax', message: 'Unknown timing anchor ":' + reference[1] + '".',
        hint: 'Declare the anchor earlier with @TIME as :name.' };
      time = anchor + Number(reference[2] ?? 0);
    } else if (cycle) {
      const clock = this.#clocks.get(cycle[1]!);
      if (!clock) return { code: 'text-syntax', message: '"' + cycle[1] + '" is not a declared timing clock.',
        hint: 'Declare clock ID with period N before using @ID*INDEX.' };
      // Cycle references multiply the period. The drawing's offset
      // moves its pulses independently of the authored cursor.
      time = clock.period * Number(cycle[2]);
    } else {
      if (!number.test(token)) return { code: 'text-unsupported', message: 'This timing coordinate is not implemented.',
        hint: 'Use a numeric timestamp, +offset, or a declared :anchor with an optional decimal offset.' };
      time = Number(token) + (token.startsWith('+') ? base : 0);
    }
    if (!Number.isFinite(time)) return { code: 'text-syntax', message: 'Time must be finite.',
      hint: 'Use a finite decimal timestamp.' };
    return time;
  }

  move(time: number, at: SourceLocation, anchor?: string): Diagnostic | undefined {
    this.cursor = time;
    this.observe(time, at);
    if (!this.#authoredTicks.has(time)) this.#authoredTicks.set(time, at);
    if (!this.#ticks.has(time)) this.#ticks.set(time, { tick: { at: time, ...(anchor && { label: anchor }) }, at });
    if (!anchor) return undefined;
    const former = this.#anchors.get(anchor);
    this.#anchors.set(anchor, time);
    if (former === undefined) return undefined;
    if (former !== time) {
      const tick = this.#ticks.get(former)?.tick;
      if (tick?.label === anchor) delete tick.label;
    }
    return { severity: 'warning', code: 'timing-anchor-redefined', path: '$', location: at,
      message: 'Anchor ":' + anchor + '" now refers to ' + time + '.',
      hint: 'Use distinct anchors unless you intend to replace a binding.' };
  }

  observe(time: number, at: SourceLocation): void {
    if (!this.#earliest || time < this.#earliest.value) this.#earliest = { value: time, at };
    this.#latest = Math.max(this.#latest, time);
  }

  declareClock(name: string, period: number, at: SourceLocation): void {
    this.#clocks.set(name, { period, at });
    if (!this.#ticks.has(period)) this.#ticks.set(period, { tick: { at: period }, at });
  }

  window(duration?: number): { start: number; duration: number; at?: SourceLocation } {
    let first = this.#earliest;
    let last = this.#latest;
    if (duration === undefined) {
      for (const { period, at } of this.#clocks.values()) {
        if (!first || period < first.value) first = { value: period, at };
        last = Math.max(last, period);
      }
    }
    const earliest = first?.value ?? 0;
    const start = duration !== undefined && earliest >= 0 && this.timeFormat === undefined ? 0 : earliest;
    return { start, duration: duration ?? (first ? last - earliest : 0), at: first?.at };
  }

  /** The first cursor at a coordinate owns that tick and its source
   * location. An anchor can later move without discarding the old tick. */
  ticks(window: { start: number; duration: number }): RulerTick[] {
    const end = window.start + window.duration;
    return [...this.#ticks.values()]
      .filter(({ tick }) => this.#authoredTicks.has(tick.at) || (tick.at >= window.start && tick.at <= end))
      .map(entry => entry.tick.at < window.start || entry.tick.at > end
        ? { ...entry, at: this.#authoredTicks.get(entry.tick.at) ?? entry.at } : entry)
      .sort((a, b) => a.tick.at - b.tick.at);
  }
}
