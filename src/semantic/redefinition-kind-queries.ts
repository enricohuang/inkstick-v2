/** Exact kind-only native query bodies, independent of model storage. */
export interface KindRedefinitionGraph {
  is(id: string, type: string): boolean;
  spend(id: string): void;
}
export interface ActivityContainmentGraph extends KindRedefinitionGraph {
  refs(id: string, field: string): readonly string[];
  issue(code: string, id: string, related: readonly string[]): Error;
}
export function nativeKindRedefinitionConsistency(
  owner: string,
  redefined: string,
  redefining: string,
  version: '2.5' | '2.5.1',
  g: KindRedefinitionGraph,
): boolean | undefined {
  if (
    !['ActivityNode', 'ActivityEdge', 'RedefinableTemplateSignature'].includes(owner) &&
    !(owner === 'FinalState' && version === '2.5.1')
  )
    return undefined;
  g.spend(redefined);
  return g.is(redefining, owner);
}
/** StructuredActivityNode explicitly delegates to Action::containingActivity. */
export function nativeContainingActivity(start: string, g: ActivityContainmentGraph): string | undefined {
  if (!g.is(start, 'ActivityNode')) throw g.issue('activity-containing-node-required', start, []);
  return nativeActivityContext(start, g);
}
/** Dynamic Group dispatch preserves StructuredActivityNode's Action qualifier. */
export function nativeActivityContext(start: string, g: ActivityContainmentGraph): string | undefined {
  const active = new Set<string>();
  const one = (id: string, field: string): string | undefined => {
    const values = g.refs(id, field);
    if (values.length > 1) throw g.issue('activity-containing-single-valued-reference', id, values);
    return values[0];
  };
  const visit = (id: string): string | undefined => {
    g.spend(id);
    const node = g.is(id, 'ActivityNode');
    if (!node && !g.is(id, 'ActivityGroup')) throw g.issue('activity-containing-receiver-required', id, []);
    if (active.has(id)) throw g.issue('activity-containing-cycle', id, [start]);
    active.add(id);
    const parent = one(id, node ? 'inStructuredNode' : 'superGroup');
    if (parent !== undefined) return visit(parent);
    return one(id, node ? 'activity' : 'inActivity');
  };
  return visit(start);
}
