import { everyNativeRule } from './action-rule-context.js';
import type { NativeMultiplicity } from './multiplicity.js';
export const nativeLoopRuleNames = [
  'result_no_incoming',
  'input_edges',
  'executable_nodes',
  'body_output_pins',
  'setup_test_and_body',
  'matching_output_pins',
  'matching_loop_variables',
  'matching_result_pins',
  'loop_variable_outgoing',
] as const;
export interface LoopRuleGraph {
  spend(id: string): void;
  refs(id: string, field: string): readonly string[];
  ordered(id: string, field: string): readonly string[];
  is(id: string, type: string): boolean;
  type(id: string): string | undefined;
  flag(id: string, field: 'isOrdered' | 'isUnique'): boolean;
  allOwnedNodes(id: string): readonly string[];
  allActions(id: string): readonly string[];
  multiplicity(id: string): NativeMultiplicity;
  includes(a: string, b: string): boolean;
  conforms(a: string, b: string): boolean;
  unknown(id: string, code: string, message: string): Error;
}
/** Evaluate the selected LoopNode constraints from UML 2.5.1 §16.14.30. */
export function nativeLoopRule(id: string, rule: string, g: LoopRuleGraph): boolean {
  g.spend(id);
  const equal = (a: readonly string[], b: readonly string[]) => {
    const s = new Set(a),
      t = new Set(b);
    if (s.size !== t.size) return false;
    for (const x of s) {
      g.spend(x);
      if (!t.has(x)) return false;
    }
    return true;
  };
  if (rule === 'result_no_incoming' || rule === 'input_edges')
    return g
      .refs(id, rule === 'result_no_incoming' ? 'result' : 'loopVariableInput')
      .every((pin) => g.refs(pin, rule === 'result_no_incoming' ? 'incoming' : 'outgoing').length === 0);
  if (rule === 'executable_nodes')
    return equal(
      [...g.refs(id, 'setupPart'), ...g.refs(id, 'test'), ...g.refs(id, 'bodyPart')],
      g.refs(id, 'node').filter((n) => {
        g.spend(n);
        return g.is(n, 'ExecutableNode');
      }),
    );
  if (rule === 'setup_test_and_body') {
    const sets = ['setupPart', 'test', 'bodyPart'].map((f) => new Set(g.refs(id, f)));
    for (let a = 0; a < 3; a++)
      for (let b = a + 1; b < 3; b++)
        for (const x of sets[a]!) {
          g.spend(x);
          if (sets[b]!.has(x)) return false;
        }
    return true;
  }
  if (rule === 'body_output_pins') {
    const outputs = new Set<string>();
    for (const body of g.refs(id, 'bodyPart'))
      for (const action of g.allActions(body))
        for (const output of g.refs(action, 'output')) {
          g.spend(output);
          outputs.add(output);
        }
    return g.refs(id, 'bodyOutput').every((output) => {
      g.spend(output);
      return outputs.has(output);
    });
  }
  if (rule === 'loop_variable_outgoing') {
    const members = new Set(g.allOwnedNodes(id));
    for (const pin of g.refs(id, 'loopVariable'))
      for (const edge of g.refs(pin, 'outgoing'))
        for (const target of g.refs(edge, 'target')) {
          g.spend(target);
          if (!members.has(target)) return false;
        }
    return true;
  }
  // UML 2.5.1 §16.14.30 pairs these ordered roles by position.
  // Body output Types may conform to the variable Type. Input and result Types must match exactly.
  const vars = g.ordered(id, 'loopVariable'),
    pins = g.ordered(
      id,
      rule === 'matching_output_pins'
        ? 'bodyOutput'
        : rule === 'matching_loop_variables'
          ? 'loopVariableInput'
          : 'result',
    );
  if (vars.length !== pins.length) return false;
  return everyNativeRule(
    vars.map((variable, i) => () => {
      const pin = pins[i]!;
      g.spend(pin);
      const a = g.type(pin),
        b = g.type(variable);
      if (rule === 'matching_output_pins')
        return everyNativeRule([
          () => {
            if (a === undefined || b === undefined)
              throw g.unknown(
                pin,
                'loop-pin-type-inconclusive',
                'The native conformsTo call needs established body/variable Types;no Boolean is inferred for absent context.',
              );
            return g.conforms(a, b);
          },
          () => g.flag(variable, 'isOrdered') === g.flag(pin, 'isOrdered'),
          () => g.flag(variable, 'isUnique') === g.flag(pin, 'isUnique'),
          () => g.includes(variable, pin),
        ]);
      return everyNativeRule([
        () => a === b,
        () => g.flag(variable, 'isUnique') === g.flag(pin, 'isUnique'),
        () => g.multiplicity(variable).lower === g.multiplicity(pin).lower,
        () => g.multiplicity(variable).upper === g.multiplicity(pin).upper,
      ]);
    }),
  );
}
