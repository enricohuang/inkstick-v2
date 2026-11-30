import { checkCalendarOptions, formatCalendarDate } from '../calendar.js';
import { packageVersion } from '../package-version.js';
import { ExpressionFailure } from './expression-failure.js';
import { maximumSourceInteger, sourceInteger } from './integers.js';
import { displayValue, type SourceValue } from './json-values.js';
import type { PreprocessRuntimeOptions } from './types.js';

export const runtimeBuiltinNames = ['%date', '%now', '%random', '%getenv', '%version', '%feature'] as const;
export type RuntimeBuiltin = typeof runtimeBuiltinNames[number];
const argumentLimits: Record<RuntimeBuiltin, [number, number]> = {
  '%date': [0, 3], '%now': [0, 0], '%random': [0, 2], '%getenv': [1, 1], '%version': [0, 0], '%feature': [1, 1],
};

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
  readonly #version: string;
  readonly #environment = new Map<string, string>();
  #randomState: number;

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
    this.#randomState = options.seed ?? 23;
    if (!Number.isInteger(this.#randomState) || this.#randomState < 1 || this.#randomState > maximumSourceInteger)
      throw new ExpressionFailure('Runtime seed must be an integer from 1 to 2147483647.', 0);
    if (options.version !== undefined && (typeof options.version !== 'string' || options.version.length > 8000))
      throw new ExpressionFailure('Runtime version must be a string of at most 8000 characters.', 0);
    if (options.environment !== undefined &&
        (!options.environment || typeof options.environment !== 'object' || Array.isArray(options.environment)))
      throw new ExpressionFailure('Runtime environment must be a map of string values.', 0);
    this.#version = options.version ?? packageVersion;
    let characters = 0;
    // Snapshot the explicit map before invoking source resolvers. The
    // PlantUML spelling %getenv uses only this supplied data in Inkstick.
    // https://plantuml.com/preprocessing
    for (const [name, value] of Object.entries(options.environment ?? {})) {
      if (!name || name.length > 8000 || name.includes('\0') || typeof value !== 'string')
        throw new ExpressionFailure('Runtime environment needs nonempty names without NUL and string values.', 0);
      characters += name.length + value.length;
      if (this.#environment.size >= 1000 || characters > 200_000)
        throw new ExpressionFailure('Runtime environment exceeds 1000 entries/200000 characters.', 0, true);
      this.#environment.set(name, value);
    }
    this.#locale = options.locale;
    this.#zone = options.timeZone;
  }

  evaluate(name: RuntimeBuiltin, args: readonly SourceValue[], offset: number): SourceValue {
    const [minimum, maximum] = argumentLimits[name];
    if (args.length < minimum || args.length > maximum)
      throw new ExpressionFailure('Invalid argument count for ' + name + '.', offset);
    if (name === '%now') return Math.floor(this.#now / 1000) | 0;
    if (name === '%random') return this.random(args, offset);
    if (name === '%getenv') return this.#environment.get(displayValue(args[0]!)) ?? '';
    if (name === '%version') return this.#version;
    // PlantUML Preprocessing, “Builtin functions” defines %feature as a
    // capability query. Keep the supported names explicit and stable.
    // https://plantuml.com/preprocessing#builtin-functions
    if (name === '%feature') return Number(['style', 'theme'].includes(displayValue(args[0]!).toLowerCase()));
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

  /** PlantUML Preprocessing, “%random builtin function” uses a half-open
   * interval. Keep the deterministic Inkstick stream local to the
   * expansion. Reject the leftover range before reducing modulo width.
   * https://plantuml.com/preprocessing */
  private random(args: readonly SourceValue[], offset: number): number {
    const bounds = args.map(value => {
      if (typeof value !== 'number') throw new ExpressionFailure(
        'Random bounds require integer values; use %intval for a string or JSON number.', offset, false,
        'Convert strings or JSON numbers with %intval; use %random(max) or %random(min,max).');
      return sourceInteger(value, offset);
    });
    const min = bounds.length === 2 ? bounds[0]! : 0;
    const max = bounds.at(-1) ?? 2;
    const width = max - min;
    if (width < 1 || width > maximumSourceInteger) throw new ExpressionFailure(
      'Random interval must have a positive signed 32-bit width; maximum is exclusive.', offset, false,
      'Choose integer bounds with 1 <= max-min <= 2147483647; the upper bound is excluded.');
    const limit = 2 ** 32 - 2 ** 32 % width;
    let sample: number;
    do {
      let state = this.#randomState;
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      sample = this.#randomState = state >>> 0;
    } while (sample >= limit);
    return min + sample % width;
  }
}
