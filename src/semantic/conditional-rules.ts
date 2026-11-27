import { everyNativeRule, type ActionRuleGraph } from './action-rule-context.js';
export const nativeConditionalRuleIds = [
  'ConditionalNode-result_no_incoming',
  'ConditionalNode-no_input_pins',
  'ConditionalNode-one_clause_with_executable_node',
  'ConditionalNode-matching_output_pins',
  'ConditionalNode-executable_nodes',
  'ConditionalNode-clause_no_predecessor',
  'Clause-body_output_pins',
  'Clause-decider_output',
  'Clause-test_and_body',
] as const;
/** Evaluate the Clause and ConditionalNode constraints in UML 2.5.1 §§16.14.11 and 16.14.15. */
export function nativeConditionalRule(id: string, rule: string, g: ActionRuleGraph): boolean {
  g.spend(id);
  const outputs = (field: string) => {
    const pins = new Set<string>();
    for (const node of g.refs(id, field))
      for (const action of g.allActions(node))
        for (const pin of g.refs(action, 'output')) {
          g.spend(pin);
          pins.add(pin);
        }
    return pins;
  };
  if (rule === 'Clause-body_output_pins') {
    const pins = outputs('body');
    return g.refs(id, 'bodyOutput').every((pin) => {
      g.spend(pin);
      return pins.has(pin);
    });
  }
  if (rule === 'Clause-decider_output') {
    const pin = g.refs(id, 'decider')[0];
    if (pin === undefined) return false;
    return everyNativeRule([
      () => outputs('test').has(pin),
      () => g.booleanType(pin),
      () => g.multiplicity(pin).lower === '1' && g.multiplicity(pin).upper === '1',
    ]);
  }
  if (rule === 'Clause-test_and_body') {
    const tests = new Set(g.refs(id, 'test'));
    return g.refs(id, 'body').every((n) => {
      g.spend(n);
      return !tests.has(n);
    });
  }
  if (rule === 'ConditionalNode-result_no_incoming')
    return g.refs(id, 'result').every((pin) => g.refs(pin, 'incoming').length === 0);
  if (rule === 'ConditionalNode-no_input_pins') return g.refs(id, 'input').length === 0;
  const clauses = g.refs(id, 'clause');
  if (rule === 'ConditionalNode-clause_no_predecessor') {
    const members = new Set(clauses),
      seen = new Set<string>(),
      queue = clauses.flatMap((c) => g.refs(c, 'predecessorClause'));
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i]!;
      g.spend(c);
      if (members.has(c)) return false;
      if (seen.has(c)) continue;
      seen.add(c);
      queue.push(...g.refs(c, 'predecessorClause'));
    }
    return true;
  }
  const executables = () =>
      g.refs(id, 'node').filter((n) => {
        g.spend(n);
        return g.is(n, 'ExecutableNode');
      }),
    parts = (c: string) => new Set([...g.refs(c, 'test'), ...g.refs(c, 'body')]);
  if (rule === 'ConditionalNode-one_clause_with_executable_node') {
    const sets = clauses.map(parts);
    return executables().every((n) => {
      let count = 0;
      for (const s of sets) {
        g.spend(n);
        if (s.has(n)) count++;
      }
      return count === 1;
    });
  }
  if (rule === 'ConditionalNode-executable_nodes') {
    const assigned = new Set(clauses.flatMap((c) => [...parts(c)])),
      nodes = new Set(executables());
    if (assigned.size !== nodes.size) return false;
    for (const n of assigned) {
      g.spend(n);
      if (!nodes.has(n)) return false;
    }
    return true;
  }
  // The result pins are positional in every Clause. Compare each body output
  // with the corresponding result rather than unioning outputs across clauses.
  if (rule === 'ConditionalNode-matching_output_pins')
    return everyNativeRule(
      clauses.map((c) => () => {
        const result = g.ordered(id, 'result'),
          body = g.ordered(c, 'bodyOutput');
        if (body.length !== result.length) return false;
        return everyNativeRule(
          body.map((pin, i) => () => {
            const target = result[i]!;
            g.spend(pin);
            return everyNativeRule([
              () => {
                const a = g.type(pin),
                  b = g.type(target);
                if (a === undefined || b === undefined)
                  throw g.unknown(
                    pin,
                    'conditional-pin-type-inconclusive',
                    'Native body/result conformance needs established Type contexts.',
                  );
                return g.conforms(a, b);
              },
              () => g.flag(pin, 'isOrdered') === g.flag(target, 'isOrdered'),
              () => g.flag(pin, 'isUnique') === g.flag(target, 'isUnique'),
              () => g.includes(target, pin),
            ]);
          }),
        );
      }),
    );
  throw new Error('Unknown native Conditional/Clause rule ' + rule);
}
