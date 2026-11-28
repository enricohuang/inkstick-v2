import { checkCalendarOptions, formatCalendarDate } from '../calendar.js';
import { ExpressionFailure } from './expression-failure.js';
import { displayValue, type SourceValue } from './json-values.js';
import type { PreprocessRuntimeOptions } from './types.js';

export const runtimeBuiltinNames = ['%date', '%now'] as const;
export type RuntimeBuiltin = typeof runtimeBuiltinNames[number];

export function isRuntimeFunction(name: string): name is RuntimeBuiltin {
  return (runtimeBuiltinNames as readonly string[]).includes(name);
}

/** PlantUML Preprocessing, “Builtin functions”. A single clock snapshot
 * serves expressions, display interpolation and included source within
 * the same expansion. https://plantuml.com/preprocessing#builtin-functions */
export class PreprocessRuntime {
  readonly #now: number;
  readonly #locale: string | undefined;
  readonly #zone: string | undefined;

  constructor(options: PreprocessRuntimeOptions = {}) {
    try {
      checkCalendarOptions(options);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new ExpressionFailure(error.message, 0);
    }
    this.#now = options.now ?? Date.now();
    if (!Number.isSafeInteger(this.#now) || Math.abs(this.#now) > 8_640_000_000_000_000)
      throw new ExpressionFailure('Runtime now must be a safe epoch-millisecond integer in the JavaScript Date range.', 0);
    this.#locale = options.locale;
    this.#zone = options.timeZone;
  }

  evaluate(name: RuntimeBuiltin, args: readonly SourceValue[], offset: number): SourceValue {
    if (args.length > (name === '%date' ? 3 : 0))
      throw new ExpressionFailure('Invalid argument count for ' + name + '.', offset);
    if (name === '%now') return Math.floor(this.#now / 1000) | 0;
    const [pattern, timestamp, zone] = args;
    // An authored integer has already passed the signed 32-bit range
    // check. A JSON number or string stays a separate value type.
    const at = timestamp === undefined ? this.#now / 1000 : typeof timestamp === 'number' ? timestamp : 0;
    try {
      return formatCalendarDate(at, pattern === undefined ? 'EEE MMM dd HH:mm:ss z yyyy' : displayValue(pattern), {
        locale: pattern === undefined ? 'en-US' : this.#locale,
        timeZone: zone === undefined ? this.#zone : displayValue(zone),
      });
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new ExpressionFailure(error.message, offset, false,
        'Use documented Java date letters, quote literal words, and supply a valid IANA timezone as the third argument.');
    }
  }
}
