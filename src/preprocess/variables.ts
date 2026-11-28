import { displayValue, type SourceValue } from './json-values.js';
import { ExpressionFailure } from './scalar-expression.js';
import type { PreprocessValue } from './types.js';

const namePattern = /^\$?[A-Za-z_]\w*$/;

export class VariableScope {
  readonly #values = new Map<string, { value: SourceValue; characters: number }>();
  #size = 0;
  #work = 0;

  constructor(input: Readonly<Record<string, PreprocessValue>> = {}) {
    for (const [name, value] of Object.entries(input)) {
      if (!namePattern.test(name)) throw new ExpressionFailure('Invalid initial variable name.', 0);
      let snapshot: PreprocessValue;
      try {
        snapshot = structuredClone(value);
        if (typeof snapshot === 'number' && !Number.isFinite(snapshot)) throw new TypeError('Non-finite number');
        if (typeof JSON.stringify(snapshot) !== 'string') throw new TypeError('Invalid JSON value');
      } catch {
        throw new ExpressionFailure('Initial variables require finite, acyclic JSON data.', 0);
      }
      this.set(name, snapshot);
    }
  }

  get(name: string): SourceValue | undefined {
    return this.#values.get(name)?.value;
  }

  set(name: string, value: SourceValue): void {
    const characters = displayValue(value).length;
    if (characters > 200_000) throw new ExpressionFailure('Variable data exceeds 200000 characters.', 0, true);
    this.#work += characters;
    if (this.#work > 10_000_000) throw new ExpressionFailure('Cumulative variable data exceeds 10000000 characters.', 0, true);
    const previous = this.#values.get(name);
    if (!previous && this.#values.size >= 1000) throw new ExpressionFailure('Variable scope exceeds 1000 entries.', 0, true);
    const size = this.#size - (previous?.characters ?? 0) + characters;
    if (size > 2_000_000) throw new ExpressionFailure('Variable scope data exceeds 2000000 characters.', 0, true);
    this.#values.set(name, { value, characters });
    this.#size = size;
  }

  describe(): string[] {
    return [...this.#values.keys()].sort().map(name => `global ${name} = ${displayValue(this.#values.get(name)!.value)}`);
  }

  delete(name: string): void {
    this.#size -= this.#values.get(name)?.characters ?? 0;
    this.#values.delete(name);
  }
}
