import { types } from 'node:util';
import { immutableData } from './immutable.js';
import { readSemanticJson, SemanticDataError, type SemanticDiagnostic } from './resources.js';

export const nativeValidationPhases = ['preflight', 'catalog', 'native', 'projection'] as const;
export type NativeValidationPhase = (typeof nativeValidationPhases)[number];
export interface NativeValidationWork {
  readonly maxSteps: number;
  readonly usedSteps: number;
  readonly exhausted: boolean;
  readonly phases: Readonly<Record<NativeValidationPhase, number>>;
}
function malformed(code: string, path: string, message: string): SemanticDataError {
  return new SemanticDataError([
    {
      severity: 'error',
      category: 'malformed-transport',
      code,
      path,
      message,
      hint: 'Supply finite passive native validation data and positive safe-integer limits;host accounting stays outside model JSON.',
    },
  ]);
}
/** Ordinary Error deliberately bypasses native SemanticDataError aggregation. */
export class NativeValidationWorkLimitError extends Error {
  readonly diagnostic: SemanticDiagnostic;
  constructor(maxSteps: number, usedSteps: number, requested: number, phase: NativeValidationPhase) {
    super(
      `Native validation work in ${phase} needs ${requested} units with ${maxSteps - usedSteps} remaining.`,
    );
    this.name = 'NativeValidationWorkLimitError';
    this.diagnostic = immutableData({
      severity: 'error',
      category: 'inconclusive',
      code: 'native-validation-work-budget-exhausted',
      path: '/options/maxValidationSteps',
      message: this.message,
      hint: 'Increase the shared validation allowance or reduce the request;exhaustion cannot certify publication.',
    });
    Object.freeze(this);
  }
}
/** One request owner;native callbacks never reset its counter or swallow exhaustion. */
export class NativeValidationBudget {
  readonly maxSteps: number;
  #used = 0;
  #phases: Record<NativeValidationPhase, number> = {
    preflight: 0,
    catalog: 0,
    native: 0,
    projection: 0,
  };
  #failure?: NativeValidationWorkLimitError;
  constructor(maxSteps = 1000000) {
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw malformed(
        'native-validation-work-options',
        '/options/maxValidationSteps',
        'Use a positive safe-integer shared allowance.',
      );
    this.maxSteps = maxSteps;
    Object.freeze(this);
  }
  spend(amount = 1, phase: NativeValidationPhase = 'native'): void {
    if (this.#failure) throw this.#failure;
    if (!Number.isSafeInteger(amount) || amount < 0 || !nativeValidationPhases.includes(phase))
      throw malformed(
        'native-validation-work-units',
        '/work',
        'Trusted work units must be nonnegative safe integers in a declared phase.',
      );
    if (amount > this.maxSteps - this.#used) {
      this.#failure = new NativeValidationWorkLimitError(this.maxSteps, this.#used, amount, phase);
      throw this.#failure;
    }
    this.#used += amount;
    this.#phases[phase] += amount;
  }
  consumer(phase: NativeValidationPhase = 'native'): () => void {
    return () => this.spend(1, phase);
  }
  snapshot(): NativeValidationWork {
    return immutableData({
      maxSteps: this.maxSteps,
      usedSteps: this.#used,
      exhausted: this.#failure !== undefined,
      phases: { ...this.#phases },
    });
  }
}

interface Frame {
  value: unknown;
  depth: number;
  path: string;
  leave?: boolean;
}
const escape = (s: string) => s.replaceAll('~', '~0').replaceAll('/', '~1');
/**
 * Read passive input before schema or model traversal. Inspect descriptors
 * without invoking accessors. An active-path set admits shared records
 * while rejecting cycles.
 */
export function readNativeValidationData(
  input: unknown,
  budget: NativeValidationBudget,
  options: {
    readonly sourceName?: string;
    readonly maxDepth?: number;
    readonly maxCharacters?: number;
  } = {},
): unknown {
  const maxDepth = options.maxDepth ?? 64,
    maxCharacters = options.maxCharacters ?? 4000000;
  if (
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1 ||
    maxDepth > 256 ||
    !Number.isSafeInteger(maxCharacters) ||
    maxCharacters < 1
  )
    throw malformed(
      'native-validation-data-options',
      '/options',
      'Use finite positive character/depth limits;depth cannot exceed256.',
    );
  const unavailable = (code: string, path: string, message: string): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'inconclusive',
        code,
        path,
        message,
        hint: 'Reduce the passive request or increase the explicit transport limit;no native result was established.',
      },
    ]);
  };
  if (typeof input === 'string' && input.length > maxCharacters)
    unavailable(
      'native-validation-data-character-limit',
      '',
      'Raw JSON exceeds its explicit character limit.',
    );
  budget.spend(1, 'preflight');
  const value = readSemanticJson(input, { sourceName: options.sourceName }),
    active = new Set<object>(),
    stack: Frame[] = [{ value, depth: 0, path: '' }];
  while (stack.length) {
    const f = stack.pop()!;
    if (f.leave) {
      active.delete(f.value as object);
      continue;
    }
    budget.spend(1, 'preflight');
    if (f.depth > maxDepth)
      unavailable(
        'native-validation-data-depth-limit',
        f.path,
        'Passive data exceeds its explicit depth limit.',
      );
    if (
      f.value === null ||
      f.value === undefined ||
      typeof f.value === 'boolean' ||
      (typeof f.value === 'number' && Number.isFinite(f.value))
    )
      continue;
    if (typeof f.value === 'string') {
      budget.spend(f.value.length, 'preflight');
      continue;
    }
    const fail = (message: string, path = f.path): never => {
      throw malformed('non-passive-native-validation-data', path, message);
    };
    if (typeof f.value !== 'object')
      fail(
        'Use passive JSON values;functions,nonfinite numbers and BigInt require their canonical data representation.',
      );
    const object = f.value as object;
    if (types.isProxy(object)) fail('Proxy objects are not passive JSON data.');
    const array = Array.isArray(object),
      prototype = Object.getPrototypeOf(object);
    if (
      array
        ? prototype !== Array.prototype
        : prototype !== Object.prototype && prototype !== null
    )
      fail('Use plain JSON records and arrays.');
    if (active.has(object)) fail('Passive native validation data cannot contain a cycle.');
    active.add(object);
    stack.push({ ...f, leave: true });
    const keys = Reflect.ownKeys(object);
    budget.spend(keys.length, 'preflight');
    let indices = 0;
    for (const key of keys) {
      if (typeof key !== 'string') fail('Symbol fields are not JSON data.');
      const field = key as string;
      if (array && field === 'length') continue;
      budget.spend(field.length, 'preflight');
      const d = Object.getOwnPropertyDescriptor(object, field)!;
      if (!d.enumerable || !('value' in d))
        fail(
          'Accessors and hidden fields are not passive JSON data.',
          f.path + '/' + escape(field),
        );
      if (array) {
        const length = Object.getOwnPropertyDescriptor(object, 'length')!.value as number;
        if (!/^(0|[1-9]\d*)$/.test(field) || Number(field) >= length)
          fail('Arrays cannot contain non-JSON fields.', f.path + '/' + escape(field));
        indices++;
      }
      stack.push({ value: d.value, depth: f.depth + 1, path: f.path + '/' + escape(field) });
    }
    if (array && indices !== Object.getOwnPropertyDescriptor(object, 'length')!.value)
      fail('Sparse arrays are not passive JSON data.');
  }
  return value;
}
