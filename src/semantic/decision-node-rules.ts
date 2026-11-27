import {
  nativeActivityEffectFree,
  type ActivityBehaviorRuleGraph,
} from './activity-behavior-contracts.js';
import { objectFlowEndpoints } from './object-flow-rules.js';
export const nativeDecisionNodeRules = [
  'zero_input_parameters',
  'edges',
  'decision_input_flow_incoming',
  'two_input_parameters',
  'incoming_outgoing_edges',
  'incoming_control_one_input_parameter',
  'parameters',
  'incoming_object_one_input_parameter',
] as const;
export type DecisionNodeProseObligation = 'structure' | 'parameters' | 'input-types' | 'else-guards';
const one = (id: string, field: string, g: ActivityBehaviorRuleGraph): string | undefined => {
  g.spend(id);
  const values = g.refs(id, field);
  if (values.length > 1) throw g.issue('decision-node-single-valued-reference', id, values);
  return values[0];
};
const direction = (id: string, g: ActivityBehaviorRuleGraph) => g.scalar(id, 'direction');
/** UML 2.5.1 §15.3.3.6 specifies input and result roles in prose. */
export function nativeDecisionNodeSignature(id: string, g: ActivityBehaviorRuleGraph): boolean {
  const behavior = one(id, 'decisionInput', g);
  if (behavior === undefined) return true;
  const params = g.refs(behavior, 'ownedParameter');
  let returns = 0;
  for (const p of params) {
    g.spend(p);
    const d = direction(p, g);
    if (d === 'out' || d === 'inout') return false;
    if (d === 'return') returns++;
  }
  return returns === 1;
}
export function nativeDecisionNodeRule(id: string, rule: string, g: ActivityBehaviorRuleGraph): boolean {
  g.spend(id);
  const incoming = g.refs(id, 'incoming'),
    outgoing = g.refs(id, 'outgoing'),
    flow = one(id, 'decisionInputFlow', g),
    behavior = one(id, 'decisionInput', g),
    allObject = incoming.every((e) => {
      g.spend(e);
      return g.is(e, 'ObjectFlow');
    }),
    anyControl = incoming.some((e) => {
      g.spend(e);
      return g.is(e, 'ControlFlow');
    });
  if (rule === 'incoming_outgoing_edges')
    return (incoming.length === 1 || incoming.length === 2) && outgoing.length > 0;
  if (rule === 'decision_input_flow_incoming') return flow !== undefined && incoming.includes(flow);
  if (rule === 'edges') {
    const edges = [...new Set([...incoming, ...outgoing])].filter((e) => e !== flow),
      all = (kind: string) =>
        edges.every((e) => {
          g.spend(e);
          return g.is(e, kind);
        });
    return all('ControlFlow') || all('ObjectFlow');
  }
  if (behavior === undefined) return true;
  if (rule === 'parameters') {
    let nonreturn = 0;
    for (const p of g.refs(behavior, 'ownedParameter')) {
      g.spend(p);
      const d = direction(p, g);
      if (d === 'out' || d === 'inout') return false;
      if (d !== 'return') nonreturn++;
    }
    return nonreturn === 1;
  }
  const active =
    rule === 'zero_input_parameters'
      ? flow === undefined && anyControl
      : rule === 'two_input_parameters'
        ? flow !== undefined && allObject
        : rule === 'incoming_control_one_input_parameter'
          ? flow !== undefined && anyControl
          : flow === undefined && allObject;
  if (!active) return true;
  return (
    g.parameters(behavior, 'input').length ===
    (rule === 'zero_input_parameters' ? 0 : rule === 'two_input_parameters' ? 2 : 1)
  );
}
/** Known published conflicts do not turn valid prose signatures into invalid UML. */
export function nativeDecisionNodeSourceConflict(
  id: string,
  rule: string,
  g: ActivityBehaviorRuleGraph,
): boolean {
  return rule === 'decision_input_flow_incoming'
    ? one(id, 'decisionInputFlow', g) === undefined
    : rule === 'parameters' && nativeDecisionNodeSignature(id, g);
}
export function nativeDecisionNodeContract(
  id: string,
  g: ActivityBehaviorRuleGraph,
): { readonly value: boolean; readonly failed?: DecisionNodeProseObligation } {
  const fail = (failed: DecisionNodeProseObligation) => ({ value: false, failed }),
    incoming = g.refs(id, 'incoming'),
    outgoing = g.refs(id, 'outgoing'),
    flow = one(id, 'decisionInputFlow', g),
    behavior = one(id, 'decisionInput', g),
    primary = incoming.filter((e) => e !== flow);
  if (
    primary.length !== 1 ||
    outgoing.length === 0 ||
    (flow !== undefined && !incoming.includes(flow)) ||
    incoming.length !== (flow === undefined ? 1 : 2)
  )
    return fail('structure');
  const main = primary[0]!,
    kind = g.is(main, 'ObjectFlow')
      ? 'ObjectFlow'
      : g.is(main, 'ControlFlow')
        ? 'ControlFlow'
        : undefined;
  if (
    kind === undefined ||
    !outgoing.every((e) => {
      g.spend(e);
      return g.is(e, kind);
    })
  )
    return fail('structure');
  let elses = 0;
  for (const edge of outgoing) {
    g.spend(edge);
    const guard = one(edge, 'guard', g);
    if (guard !== undefined && g.is(guard, 'Expression') && g.scalar(guard, 'symbol') === 'else') {
      if (g.refs(guard, 'operand').length)
        throw g.unavailable('decision-node-else-expression-uninterpreted', guard, [id]);
      if (++elses > 1) return fail('else-guards');
    }
  }
  if (behavior === undefined) return { value: true };
  if (!nativeDecisionNodeSignature(id, g)) return fail('parameters');
  const inputs = g.parameters(behavior, 'input'),
    inputEdges = [...(kind === 'ObjectFlow' ? [main] : []), ...(flow === undefined ? [] : [flow])];
  if (inputs.length !== inputEdges.length) return fail('parameters');
  for (const [i, edge] of inputEdges.entries()) {
    const source = one(edge, 'source', g);
    if (source === undefined) throw g.issue('decision-node-null-receiver', edge, [id]);
    const origins = objectFlowEndpoints(source, 'upstream', g),
      param = inputs[i]!,
      paramType = one(param, 'type', g);
    if (!origins.length)
      throw g.unavailable('decision-node-input-origin-uninterpreted', id, [edge, param]);
    for (const origin of origins) {
      g.spend(origin);
      const type = one(origin, 'type', g);
      if (type === undefined || paramType === undefined)
        throw g.unavailable('decision-node-input-type-uninterpreted', id, [origin, param]);
      if (!g.conforms(type, paramType)) return fail('input-types');
    }
  }
  return { value: nativeActivityEffectFree(behavior, g, 'decision-node') };
}
