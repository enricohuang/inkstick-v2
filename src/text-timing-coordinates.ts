import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { TimingTick } from './model.js';

const decimal = /(?:\d+(?:\.\d+)?|\.\d+)/.source;
const number = new RegExp('^[+-]?' + decimal + '$');
export const timingAnchor = /[\p{L}\p{N}_.]+/u.source;
const anchored = new RegExp('^:(' + timingAnchor + ')([+-]' + decimal + ')?$', 'u');
const coordinatePrefix = new RegExp('^(?::' + timingAnchor + '(?:[+-]' + decimal + ')?|[+-]?' + decimal + ')', 'u');

export function isTimingCoordinate(value: string): boolean {
  return number.test(value) || anchored.test(value);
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
  readonly #anchors = new Map<string, number>();
  readonly #ticks = new Map<number, RulerTick>();
  #earliest?: { value: number; at: SourceLocation };
  #latest = -Infinity;

  resolve(token: string, base = this.cursor ?? 0): number | CoordinateError {
    const reference = anchored.exec(token);
    let time: number;
    if (reference) {
      const anchor = this.#anchors.get(reference[1]!);
      if (anchor === undefined) return { code: 'text-syntax', message: 'Unknown timing anchor ":' + reference[1] + '".',
        hint: 'Declare the anchor earlier with @TIME as :name.' };
      time = anchor + Number(reference[2] ?? 0);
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

  window(duration?: number): { start: number; duration: number; at?: SourceLocation } {
    const earliest = this.#earliest?.value ?? 0;
    const start = duration !== undefined && earliest >= 0 ? 0 : earliest;
    return { start, duration: duration ?? (this.#earliest ? this.#latest - earliest : 0), at: this.#earliest?.at };
  }

  /** The first cursor at a coordinate owns that tick and its source
   * location. An anchor can later move without discarding the old tick. */
  ticks(): RulerTick[] {
    return [...this.#ticks.values()].sort((a, b) => a.tick.at - b.tick.at);
  }
}
