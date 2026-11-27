import {
  nativeActivityEffectFree,
  type ActivityBehaviorRuleGraph,
} from './activity-behavior-contracts.js';
export const nativeObjectNodeRules = [
  'input_output_parameter',
  'selection_behavior',
  'object_flow_edges',
] as const;
const one = (id: string, field: string, g: ActivityBehaviorRuleGraph): string | undefined => {
  g.spend(id);
  const values = g.refs(id, field);
  if (values.length > 1) throw g.issue('object-node-single-valued-reference', id, values);
  return values[0];
};
/** Literal native bodies;the final inputParameters type check is deliberately retained. */
export function nativeObjectNodeRule(id: string, rule: string, g: ActivityBehaviorRuleGraph): boolean {
  g.spend(id);
  const selection = one(id, 'selection', g);
  if (rule === 'selection_behavior')
    return (selection !== undefined) === (g.scalar(id, 'ordering') === 'ordered');
  if (rule === 'object_flow_edges')
    return (
      g.scalar(id, 'isControlType') === true ||
      [...g.refs(id, 'incoming'), ...g.refs(id, 'outgoing')].every((edge) => {
        g.spend(edge);
        return g.is(edge, 'ObjectFlow');
      })
    );
  if (selection === undefined) return true;
  const inputs = g.parameters(selection, 'input'),
    outputs = g.parameters(selection, 'output');
  if (inputs.length !== 1 || outputs.length !== 1) return false;
  const input = inputs[0]!,
    m = g.multiplicity(input);
  if (m.isUnique || m.lower !== '0' || m.upper !== '*') return false;
  const type = one(id, 'type', g),
    inputType = one(input, 'type', g);
  if (type === undefined)
    throw g.unavailable('object-node-source-type-query-unavailable', id, [selection]);
  // Both published conjuncts inspect the input,not the output;the same pure query is reused.
  return inputType !== undefined && g.conforms(type, inputType);
}
/** UML 2.5.1 §§15.4.3.1 and 15.7.23 require compatible selection and query behavior. */
export function nativeObjectNodeContract(id: string, g: ActivityBehaviorRuleGraph): boolean {
  const selection = one(id, 'selection', g);
  if (selection === undefined) return true;
  const inputs = g.parameters(selection, 'input'),
    outputs = g.parameters(selection, 'output');
  if (inputs.length !== 1 || outputs.length !== 1) return false;
  const input = inputs[0]!,
    output = outputs[0]!,
    mi = g.multiplicity(input),
    mo = g.multiplicity(output);
  if (
    mi.isOrdered ||
    mi.isUnique ||
    mi.lower !== '0' ||
    mi.upper !== '*' ||
    mo.lower !== '1' ||
    mo.upper !== '1'
  )
    return false;
  const type = one(id, 'type', g),
    inputType = one(input, 'type', g),
    outputType = one(output, 'type', g);
  if (type === undefined) {
    if (inputType !== undefined || outputType !== undefined) return false;
  } else if (
    inputType === undefined ||
    outputType === undefined ||
    !g.conforms(type, inputType) ||
    !g.conforms(outputType, type)
  )
    return false;
  return nativeActivityEffectFree(selection, g, 'object-node');
}
