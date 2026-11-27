import type { ActivityRuleGraph } from './activity-rules.js';
export interface ActivityBehaviorRuleGraph extends ActivityRuleGraph {
  parameters(id: string, kind: 'input' | 'output'): readonly string[];
  multiplicity(id: string): {
    readonly lower: string;
    readonly upper: string | '*';
    readonly isOrdered: boolean;
    readonly isUnique: boolean;
  };
  conforms(source: string, target: string): boolean;
  bound(id: string, field: 'upperBound' | 'weight'): string | '*';
  unavailable(code: string, id: string, related: readonly string[]): Error;
}
const refs = (id: string, field: string, g: ActivityBehaviorRuleGraph) => {
  g.spend(id);
  return g.refs(id, field);
};
const one = (id: string, field: string, g: ActivityBehaviorRuleGraph): string | undefined => {
  const values = refs(id, field, g);
  if (values.length > 1) throw g.issue('activity-behavior-single-valued-reference', id, values);
  return values[0];
};
/** Conservative static proof, separate from arbitrary opaque-language execution. */
export function nativeActivityEffectFree(
  behavior: string,
  g: ActivityBehaviorRuleGraph,
  prefix = 'object-flow',
): boolean {
  if (!g.is(behavior, 'Activity') || g.scalar(behavior, 'isReadOnly') !== true)
    throw g.unavailable(prefix + '-effect-proof-unavailable', behavior, []);
  const seen = new Set<string>(),
    nodes = [...refs(behavior, 'node', g)],
    edges = [...refs(behavior, 'edge', g)];
  for (const node of nodes) {
    g.spend(node);
    if (seen.has(node)) continue;
    seen.add(node);
    if (g.is(node, 'StructuredActivityNode')) {
      nodes.push(...refs(node, 'node', g));
      edges.push(...refs(node, 'edge', g));
    } else if (g.is(node, 'Action'))
      throw g.unavailable(prefix + '-action-effect-uninterpreted', node, [behavior]);
    if (g.is(node, 'ObjectNode')) {
      if (refs(node, 'selection', g).length)
        throw g.unavailable(prefix + '-callback-effect-uninterpreted', node, [behavior]);
      const upper = one(node, 'upperBound', g);
      if (upper !== undefined && !g.is(upper, 'LiteralSpecification'))
        throw g.unavailable(prefix + '-expression-effect-uninterpreted', upper, [behavior]);
    }
  }
  for (const edge of edges) {
    g.spend(edge);
    if (
      g.is(edge, 'ObjectFlow') &&
      (refs(edge, 'selection', g).length || refs(edge, 'transformation', g).length)
    )
      throw g.unavailable(prefix + '-callback-effect-uninterpreted', edge, [behavior]);
    for (const field of ['guard', 'weight']) {
      const value = one(edge, field, g);
      if (value !== undefined && !g.is(value, 'LiteralSpecification'))
        throw g.unavailable(prefix + '-expression-effect-uninterpreted', value, [behavior]);
    }
  }
  return true;
}
