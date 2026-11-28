import { JsonReadError } from '../json-reader.js';
import { ExpressionFailure } from './expression-failure.js';
import { maximumSourceInteger, minimumSourceInteger } from './integers.js';
import { displayValue, parseSourceJson, type SourceValue } from './json-values.js';
import type { PreprocessValue } from './types.js';

const namePattern = /^\$?[A-Za-z_]\w*$/;

export class VariableScope {
  readonly #values = new Map<string, { value: SourceValue; characters: number }>();
  #size = 0;
  readonly #work: { written: number };

  constructor(
    input: Readonly<Record<string, PreprocessValue>> = {}, private readonly global?: VariableScope,
    budget?: { written: number },
  ) {
    this.#work = budget ?? (global ? global.#work : { written: 0 });
    for (const [name, value] of Object.entries(input)) {
      if (!namePattern.test(name)) throw new ExpressionFailure('Invalid initial variable name.', 0);
      let supplied: PreprocessValue;
      let encoded: string;
      try {
        supplied = structuredClone(value);
        if (typeof supplied === 'number' && !Number.isFinite(supplied)) throw new TypeError('Non-finite number');
        encoded = JSON.stringify(supplied);
        if (typeof encoded !== 'string') throw new TypeError('Invalid JSON value');
      } catch {
        throw new ExpressionFailure('Initial variables require finite, acyclic JSON data.', 0);
      }
      // A top-level signed integer behaves like a direct assignment.
      // Numbers inside a supplied object or array keep JSON provenance.
      if (typeof supplied === 'string' || (typeof supplied === 'number' && Number.isInteger(supplied) &&
          supplied >= minimumSourceInteger && supplied <= maximumSourceInteger)) {
        this.set(name, supplied);
        continue;
      }
      try {
        this.set(name, parseSourceJson(encoded));
      } catch (error) {
        if (!(error instanceof JsonReadError)) throw error;
        throw new ExpressionFailure(error.message, 0, error.workLimit);
      }
    }
  }

  /** A called function can see globals and its own parameters. Its caller's
   * local parameters stay in the caller, even during a recursive call.
   * PlantUML Preprocessing, “Local variables”. https://plantuml.com/preprocessing */
  frame(): VariableScope {
    return new VariableScope({}, this.global ?? this);
  }

  /** A definition starts with the visible caller values and a separate
   * write scope. Copying values still counts toward the shared data budget. */
  forDefinition(): VariableScope {
    const inherited = this.global ? new Map([...this.global.#values, ...this.#values]) : this.#values;
    const scope = new VariableScope({}, undefined, this.#work);
    for (const [name, entry] of inherited) scope.set(name, entry.value);
    return scope;
  }

  get(name: string): SourceValue | undefined {
    return this.#values.has(name) ? this.#values.get(name)!.value : this.global?.get(name);
  }

  set(name: string, value: SourceValue, mode?: string): void {
    if (!namePattern.test(name)) throw new ExpressionFailure('Invalid variable name.', 0);
    if (this.global && (mode === 'global' || (mode !== 'local' && !this.#values.has(name) && this.global.#values.has(name)))) {
      this.global.set(name, value);
      return;
    }
    const characters = displayValue(value).length;
    if (characters > 200_000) throw new ExpressionFailure('Variable data exceeds 200000 characters.', 0, true);
    this.#work.written += characters;
    if (this.#work.written > 10_000_000) throw new ExpressionFailure('Cumulative variable data exceeds 10000000 characters.', 0, true);
    const previous = this.#values.get(name);
    if (!previous && this.#values.size >= 1000) throw new ExpressionFailure('Variable scope exceeds 1000 entries.', 0, true);
    const size = this.#size - (previous?.characters ?? 0) + characters;
    if (size > 2_000_000) throw new ExpressionFailure('Variable scope data exceeds 2000000 characters.', 0, true);
    this.#values.set(name, { value, characters });
    this.#size = size;
  }

  describe(): string[] {
    const scope = this.global ? 'local' : 'global';
    const own = [...this.#values.keys()].sort().map(name => `${scope} ${name} = ${displayValue(this.#values.get(name)!.value)}`);
    return this.global ? [...this.global.describe(), ...own] : own;
  }

  delete(name: string): void {
    this.global?.delete(name);
    this.#size -= this.#values.get(name)?.characters ?? 0;
    this.#values.delete(name);
  }
}
