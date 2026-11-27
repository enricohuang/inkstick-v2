import { immutableData } from './immutable.js';
import { SemanticDataError, type SemanticDiagnostic } from './resources.js';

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
