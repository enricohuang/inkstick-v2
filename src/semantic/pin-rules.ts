import type { ActivityRuleGraph } from './activity-rules.js';
export interface PinRuleGraph extends ActivityRuleGraph {
  action(id: string): readonly string[];
  allOwnedNodes(id: string): readonly string[];
  allActions(id: string): readonly string[];
  sourceNodes(id: string): readonly string[];
  targetNodes(id: string): readonly string[];
}
export const nativePinRules = {
  Pin: ['control_pins', 'not_unique'],
  InputPin: ['outgoing_edges_structured_only'],
  OutputPin: ['incoming_edges_structured_only'],
} as const;
/** UML 2.5.1 §16.14.33 defines these flags for all native Pins. */
export function nativePinFlagRule(
  rule: 'control_pins' | 'not_unique',
  scalar: (field: string) => unknown,
): boolean {
  if (rule === 'not_unique') return scalar('isUnique') === false;
  return scalar('isControl') !== true || scalar('isControlType') === true;
}
/**
 * UML 2.5.1 §16.14.55 includes both boundary Pins and recursively contained
 * nodes and nested Action Pins in StructuredActivityNode::allOwnedNodes.
 */
export function nativeActionAllOwnedNodes(start: string, g: ActivityRuleGraph): readonly string[] {
  const result = new Set<string>(),
    done = new Set<string>(),
    active = new Set<string>(),
    stack: { id: string; exit?: boolean }[] = [{ id: start }];
  while (stack.length) {
    const f = stack.pop()!;
    g.spend(f.id);
    if (f.exit) {
      active.delete(f.id);
      done.add(f.id);
      continue;
    }
    if (active.has(f.id)) throw g.issue('action-owned-nodes-cycle', f.id, [start]);
    if (done.has(f.id)) continue;
    if (!g.is(f.id, 'Action')) throw g.issue('action-owned-nodes-receiver-required', f.id, []);
    active.add(f.id);
    stack.push({ id: f.id, exit: true });
    for (const field of ['input', 'output'])
      for (const pin of g.refs(f.id, field)) {
        g.spend(pin);
        result.add(pin);
      }
    if (g.is(f.id, 'StructuredActivityNode'))
      for (const node of g.refs(f.id, 'node')) {
        g.spend(node);
        result.add(node);
        if (g.is(node, 'Action')) stack.push({ id: node });
      }
  }
  return [...result];
}
export function nativePinRule(id: string, owner: string, rule: string, g: PinRuleGraph): boolean {
  g.spend(id);
  if (owner === 'Pin')
    return nativePinFlagRule(rule as 'control_pins' | 'not_unique', (field) => g.scalar(id, field));
  const edges = g.refs(id, owner === 'InputPin' ? 'outgoing' : 'incoming');
  if (!edges.length) return true;
  const actions = g.action(id);
  if (actions.length !== 1) return false;
  const action = actions[0]!;
  if (!g.is(action, 'StructuredActivityNode')) return false;
  const members = new Set(g.allOwnedNodes(action));
  return edges.every((edge) => {
    g.spend(edge);
    const endpoints = g.refs(edge, owner === 'InputPin' ? 'target' : 'source');
    return endpoints.length === 1 && members.has(endpoints[0]!);
  });
}
