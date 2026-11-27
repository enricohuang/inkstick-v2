import {
  nativeActivityEffectFree,
  type ActivityBehaviorRuleGraph,
} from './activity-behavior-contracts.js';
export interface ObjectFlowRuleGraph extends ActivityBehaviorRuleGraph {}
export const nativeObjectFlowRules = [
  'input_and_output_parameter',
  'no_executable_nodes',
  'transformation_behavior',
  'selection_behavior',
  'compatible_types',
  'same_upper_bounds',
  'target',
  'is_multicast_or_is_multireceive',
] as const;
const refs = (id: string, field: string, g: ObjectFlowRuleGraph) => {
  g.spend(id);
  return g.refs(id, field);
};
const one = (id: string, field: string, g: ObjectFlowRuleGraph): string | undefined => {
  const values = refs(id, field, g);
  if (values.length > 1) throw g.issue('object-flow-single-valued-reference', id, values);
  return values[0];
};
const required = (id: string, field: string, g: ObjectFlowRuleGraph): string => {
  const value = one(id, field, g);
  if (value === undefined) throw g.issue('object-flow-null-receiver', id, []);
  return value;
};
/** UML 2.5.1 §15.2.3.4 types the flow using its nearest ObjectNode endpoints. */
export function objectFlowEndpoints(
  start: string,
  direction: 'upstream' | 'downstream',
  g: ObjectFlowRuleGraph,
): readonly string[] {
  const found = new Set<string>(),
    seen = new Set<string>(),
    queue = [start];
  for (const id of queue) {
    g.spend(id);
    if (seen.has(id)) continue;
    seen.add(id);
    if (g.is(id, 'ObjectNode')) {
      found.add(id);
      continue;
    }
    if (!g.is(id, 'ControlNode')) continue;
    for (const edge of refs(id, direction === 'upstream' ? 'incoming' : 'outgoing', g))
      if (g.is(edge, 'ObjectFlow'))
        queue.push(required(edge, direction === 'upstream' ? 'source' : 'target', g));
  }
  return [...found];
}
const assignable = (source: string | undefined, target: string | undefined, g: ObjectFlowRuleGraph) =>
  target === undefined || (source !== undefined && g.conforms(source, target));
const le = (a: string | '*', b: string | '*') => b === '*' || (a !== '*' && BigInt(a) <= BigInt(b));
export function nativeObjectFlowRule(id: string, rule: string, g: ObjectFlowRuleGraph): boolean {
  g.spend(id);
  if (rule === 'is_multicast_or_is_multireceive')
    return !(g.scalar(id, 'isMulticast') === true && g.scalar(id, 'isMultireceive') === true);
  if (rule === 'no_executable_nodes')
    return (
      !g.is(required(id, 'source', g), 'ExecutableNode') &&
      !g.is(required(id, 'target', g), 'ExecutableNode')
    );
  if (rule === 'selection_behavior') {
    const selection = one(id, 'selection', g);
    return selection === undefined || g.is(required(id, 'source', g), 'ObjectNode');
  }
  if (rule === 'input_and_output_parameter' || rule === 'transformation_behavior') {
    const behavior = one(id, rule === 'input_and_output_parameter' ? 'selection' : 'transformation', g);
    if (behavior === undefined) return true;
    const inputs = g.parameters(behavior, 'input'),
      outputs = g.parameters(behavior, 'output');
    if (inputs.length !== 1 || outputs.length !== 1) return false;
    return (
      rule === 'transformation_behavior' ||
      inputs.every((p) => {
        const m = g.multiplicity(p);
        return !m.isUnique && m.lower === '0' && m.upper === '*';
      })
    );
  }
  const targets = objectFlowEndpoints(required(id, 'target', g), 'downstream', g);
  if (rule === 'target') {
    const weight = g.bound(id, 'weight');
    return targets.every((target) => le(weight, g.bound(target, 'upperBound')));
  }
  const sources = objectFlowEndpoints(required(id, 'source', g), 'upstream', g);
  if (rule === 'compatible_types')
    return sources.every((source) =>
      targets.every((target) => assignable(one(source, 'type', g), one(target, 'type', g), g)),
    );
  return sources.every((source) =>
    targets.every((target) => g.bound(source, 'upperBound') === g.bound(target, 'upperBound')),
  );
}
/** UML 2.5.1 §§15.2.3.4 and 15.7.22 describe the parameter contract alongside the formal constraints. */
export function nativeObjectFlowContract(
  id: string,
  role: 'selection' | 'transformation',
  g: ObjectFlowRuleGraph,
): boolean {
  const behavior = required(id, role, g),
    inputs = g.parameters(behavior, 'input'),
    outputs = g.parameters(behavior, 'output');
  if (inputs.length !== 1 || outputs.length !== 1) return false;
  const input = inputs[0]!,
    output = outputs[0]!,
    inputType = one(input, 'type', g),
    outputType = one(output, 'type', g);
  if (role === 'selection') {
    const source = required(id, 'source', g);
    if (!g.is(source, 'ObjectNode')) return false;
    const type = one(source, 'type', g);
    if (
      g.multiplicity(input).isOrdered ||
      !le(g.multiplicity(output).upper, '1') ||
      !assignable(type, inputType, g) ||
      !assignable(outputType, type, g)
    )
      return false;
  } else {
    const sources = objectFlowEndpoints(required(id, 'source', g), 'upstream', g),
      targets = objectFlowEndpoints(required(id, 'target', g), 'downstream', g);
    if (
      !sources.every((source) => assignable(one(source, 'type', g), inputType, g)) ||
      !targets.every((target) => assignable(outputType, one(target, 'type', g), g))
    )
      return false;
  }
  return nativeActivityEffectFree(behavior, g);
}
