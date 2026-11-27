import { nativeActivityContext, type ActivityContainmentGraph } from './redefinition-kind-queries.js';
export interface ActivityRuleGraph extends ActivityContainmentGraph {
  scalar(id: string, field: string): unknown;
}
export const nativeActivityRules = {
  Activity: ['maximum_one_parameter_node', 'maximum_two_parameter_nodes'],
  ActivityEdge: ['source_and_target'],
  ActivityParameterNode: [
    'no_outgoing_edges',
    'has_parameters',
    'same_type',
    'no_incoming_edges',
    'no_edges',
  ],
  ControlFlow: ['object_nodes'],
  ActivityGroup: ['nodes_and_edges', 'not_contained'],
} as const;
/** UML 2.5.1 §15.7 models these Activity constraints over native references. */
export function nativeActivityRule(
  id: string,
  owner: string,
  rule: string,
  g: ActivityRuleGraph,
): boolean {
  const refs = (n: string, f: string) => {
    g.spend(n);
    return g.refs(n, f);
  };
  const one = (n: string, f: string) => {
    const values = refs(n, f);
    if (values.length > 1) throw g.issue('activity-rule-single-valued-reference', n, values);
    return values[0];
  };
  const required = (n: string, f: string) => {
    const value = one(n, f);
    if (value === undefined) throw g.issue('activity-rule-null-receiver', n, []);
    return value;
  };
  const direction = (n: string) => g.scalar(required(n, 'parameter'), 'direction');
  g.spend(id);
  if (owner === 'Activity')
    return refs(id, 'ownedParameter').every((parameter) => {
      const inout = g.scalar(parameter, 'direction') === 'inout';
      if (
        (rule === 'maximum_one_parameter_node' && inout) ||
        (rule === 'maximum_two_parameter_nodes' && !inout)
      )
        return true;
      const nodes = refs(id, 'node').filter(
        (n) => g.is(n, 'ActivityParameterNode') && one(n, 'parameter') === parameter,
      );
      return rule === 'maximum_one_parameter_node'
        ? nodes.length === 1
        : nodes.length === 2 &&
            nodes.filter((n) => refs(n, 'incoming').length > 0).length <= 1 &&
            nodes.filter((n) => refs(n, 'outgoing').length > 0).length <= 1;
    });
  if (owner === 'ActivityEdge') {
    const activity = one(id, 'activity');
    return (
      activity === undefined ||
      (nativeActivityContext(required(id, 'source'), g) === activity &&
        nativeActivityContext(required(id, 'target'), g) === activity)
    );
  }
  if (owner === 'ActivityParameterNode') {
    if (rule === 'same_type') return one(id, 'type') === one(required(id, 'parameter'), 'type');
    if (rule === 'has_parameters') {
      const activity = required(id, 'activity'),
        parameter = one(id, 'parameter');
      return refs(activity, 'ownedParameter').some((p) => p === parameter);
    }
    const incoming = refs(id, 'incoming').length,
      outgoing = refs(id, 'outgoing').length;
    if (rule === 'no_edges') return incoming === 0 || outgoing === 0;
    if (rule === 'no_outgoing_edges')
      return incoming === 0 || outgoing > 0 || ['out', 'inout', 'return'].includes(String(direction(id)));
    return outgoing === 0 || incoming > 0 || ['in', 'inout'].includes(String(direction(id)));
  }
  if (owner === 'ControlFlow')
    return ['source', 'target'].every((field) => {
      const endpoint = required(id, field);
      return !g.is(endpoint, 'ObjectNode') || g.scalar(endpoint, 'isControlType') === true;
    });
  if (rule === 'nodes_and_edges')
    return ['containedNode', 'containedEdge'].every((field) =>
      refs(id, field).every((n) => one(n, 'activity') === nativeActivityContext(id, g)),
    );
  const closure = (field: string) => {
    const seen = new Set<string>(),
      queue = [...refs(id, field)];
    for (const n of queue) {
      g.spend(n);
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push(...refs(n, field));
    }
    return seen;
  };
  const related = new Set([...closure('subgroup'), ...closure('superGroup')]);
  return ['containedNode', 'containedEdge'].every((field) => {
    const own = new Set(refs(id, field));
    return [...related].every((group) => refs(group, field).every((n) => !own.has(n)));
  });
}
