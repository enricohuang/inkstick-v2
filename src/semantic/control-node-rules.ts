import type { ActivityRuleGraph } from './activity-rules.js';
export const nativeControlNodeRules = {
  InitialNode: ['no_incoming_edges', 'control_edges'],
  FinalNode: ['no_outgoing_edges'],
  ForkNode: ['edges', 'one_incoming_edge'],
  JoinNode: ['one_outgoing_edge', 'incoming_object_flow'],
  MergeNode: ['one_outgoing_edge', 'edges'],
} as const;
/** Literal source predicates;token scheduling and joinSpec evaluation are separate. */
export function nativeControlNodeRule(
  id: string,
  owner: string,
  rule: string,
  g: ActivityRuleGraph,
): boolean {
  g.spend(id);
  const incoming = g.refs(id, 'incoming'),
    outgoing = g.refs(id, 'outgoing'),
    all = (edges: readonly string[], kind: string) =>
      edges.every((edge) => {
        g.spend(edge);
        return g.is(edge, kind);
      });
  if (owner === 'InitialNode')
    return rule === 'no_incoming_edges' ? incoming.length === 0 : all(outgoing, 'ControlFlow');
  if (owner === 'FinalNode') return outgoing.length === 0;
  if (rule === 'one_incoming_edge') return incoming.length === 1;
  if (rule === 'one_outgoing_edge') return outgoing.length === 1;
  if (owner === 'JoinNode') {
    const object = incoming.some((edge) => {
      g.spend(edge);
      return g.is(edge, 'ObjectFlow');
    });
    return all(outgoing, object ? 'ObjectFlow' : 'ControlFlow');
  }
  const edges = [...incoming, ...outgoing];
  return all(edges, 'ControlFlow') || all(edges, 'ObjectFlow');
}
