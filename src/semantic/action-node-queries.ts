import type { ActivityRuleGraph } from './activity-rules.js';
/**
 * UML 2.5.1 §§16.14.15, 16.14.30 and 16.14.55 specialize allActions.
 * A LoopNode or ConditionalNode contributes itself and ends that branch of traversal.
 */
export function nativeActionAllActions(start: string, g: ActivityRuleGraph): readonly string[] {
  const result = new Set<string>(),
    active = new Set<string>(),
    done = new Set<string>(),
    stack: { id: string; exit?: boolean }[] = [{ id: start }];
  while (stack.length) {
    const f = stack.pop()!;
    g.spend(f.id);
    if (f.exit) {
      active.delete(f.id);
      done.add(f.id);
      continue;
    }
    if (active.has(f.id)) throw g.issue('action-actions-cycle', f.id, [start]);
    if (done.has(f.id)) continue;
    if (!g.is(f.id, 'Action')) throw g.issue('action-actions-receiver-required', f.id, []);
    result.add(f.id);
    active.add(f.id);
    stack.push({ id: f.id, exit: true });
    if (g.is(f.id, 'StructuredActivityNode') && !g.is(f.id, 'LoopNode') && !g.is(f.id, 'ConditionalNode'))
      for (const node of g.refs(f.id, 'node')) {
        g.spend(node);
        if (g.is(node, 'Action')) stack.push({ id: node });
      }
  }
  return [...result];
}
