/** UML 2.5.1 §9.9.18.7 requires one source context to cover all target contexts. */
export interface RedefinitionContextGraph {
  ancestors(context: string): readonly string[];
  spend(context: string): void;
}
export function redefinitionContextValid(
  contexts: readonly string[],
  redefinedContexts: readonly string[],
  graph: RedefinitionContextGraph,
): boolean {
  return redefinitionContextRelated(contexts, redefinedContexts, graph, 'all');
}
/** Quantifier selection belongs to the native source adapter. */
export function redefinitionContextRelated(
  contexts: readonly string[],
  redefinedContexts: readonly string[],
  graph: RedefinitionContextGraph,
  targets: 'all' | 'any',
): boolean {
  for (const context of contexts) {
    graph.spend(context);
    const parents = new Set(graph.ancestors(context)),
      matches = (target: string) => {
        graph.spend(context);
        return parents.has(target);
      };
    if (targets === 'all' ? redefinedContexts.every(matches) : redefinedContexts.some(matches)) return true;
  }
  return false;
}
