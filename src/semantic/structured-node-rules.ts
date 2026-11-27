import type { PinRuleGraph } from './pin-rules.js';
export const nativeStructuredBoundaryRules = {
  StructuredActivityNode: ['output_pin_edges', 'edges', 'input_pin_edges'],
} as const;
/**
 * UML 2.5.1 §16.14.55 gives sourceNodes and targetNodes a direct-child scope.
 * Source candidates include child Action outputs and the enclosing node's inputs.
 * Target candidates include child Action inputs and the enclosing node's outputs.
 */
export function nativeStructuredBoundaryNodes(
  id: string,
  role: 'source' | 'target',
  g: PinRuleGraph,
): readonly string[] {
  g.spend(id);
  if (!g.is(id, 'StructuredActivityNode')) throw g.issue('structured-node-query-receiver-required', id, []);
  const body = g.refs(id, 'node'),
    result = new Set(body);
  for (const pin of g.refs(id, role === 'source' ? 'input' : 'output')) {
    g.spend(pin);
    result.add(pin);
  }
  for (const node of body) {
    g.spend(node);
    if (g.is(node, 'Action'))
      for (const pin of g.refs(node, role === 'source' ? 'output' : 'input')) {
        g.spend(pin);
        result.add(pin);
      }
  }
  return [...result];
}
/** Evaluate the three edge and Pin boundary constraints in UML 2.5.1 §16.14.55. */
export function nativeStructuredBoundaryRule(id: string, rule: string, g: PinRuleGraph): boolean {
  g.spend(id);
  const owned = new Set(g.allOwnedNodes(id));
  if (rule === 'edges') {
    const edges = (nodes: readonly string[], field: string) => {
      const found = new Set<string>();
      for (const node of nodes) {
        g.spend(node);
        for (const edge of g.refs(node, field)) {
          g.spend(edge);
          found.add(edge);
        }
      }
      return found;
    };
    const source = edges(g.sourceNodes(id), 'outgoing'),
      target = edges(g.targetNodes(id), 'incoming'),
      incoming = edges([...owned], 'incoming'),
      outgoing = edges([...owned], 'outgoing'),
      expected = new Set<string>();
    for (const edge of source) {
      g.spend(edge);
      if (incoming.has(edge)) expected.add(edge);
    }
    for (const edge of target) {
      g.spend(edge);
      if (outgoing.has(edge)) expected.add(edge);
    }
    const actual = new Set(g.refs(id, 'edge'));
    if (actual.size !== expected.size) return false;
    for (const edge of actual) {
      g.spend(edge);
      if (!expected.has(edge)) return false;
    }
    return true;
  }
  const input = rule === 'input_pin_edges';
  for (const excluded of g.refs(id, input ? 'output' : 'input')) {
    g.spend(excluded);
    owned.delete(excluded);
  }
  for (const pin of g.refs(id, input ? 'input' : 'output'))
    for (const edge of g.refs(pin, input ? 'incoming' : 'outgoing'))
      for (const endpoint of g.refs(edge, input ? 'source' : 'target')) {
        g.spend(endpoint);
        if (owned.has(endpoint)) return false;
      }
  return true;
}
/** UML 2.5.1 §16.14.30 adds LoopNode loop variables to the base sourceNodes result. */
export function nativeActivitySourceNodes(id: string, g: PinRuleGraph): readonly string[] {
  const base = nativeStructuredBoundaryNodes(id, 'source', g);
  if (!g.is(id, 'LoopNode')) return base;
  const result = new Set(base);
  for (const variable of g.refs(id, 'loopVariable')) {
    g.spend(variable);
    result.add(variable);
  }
  return [...result];
}
