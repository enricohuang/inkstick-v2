/** Graph-only template scope rules;independent of parser,renderer and record transport. */
export interface TemplateScopeGraph {
  owner(id: string): string | undefined;
  template(id: string, spend: (id: string) => void): boolean;
  classifier(id: string): boolean;
  ancestors(id: string, spend: (id: string) => void): readonly string[];
  deferredNamespaceAccess(id: string, spend: (id: string) => void): boolean;
  ownershipCycle(id: string): Error;
}
export type TemplateScopeDecision = 'allowed' | 'forbidden' | 'unsupported';
export function templateOwnershipContext(
  source: string,
  graph: TemplateScopeGraph,
  spend: (id: string) => void,
): readonly string[] {
  const result: string[] = [],
    seen = new Set<string>();
  let current: string | undefined = source;
  while (current !== undefined) {
    spend(current);
    if (seen.has(current)) throw graph.ownershipCycle(current);
    seen.add(current);
    result.push(current);
    current = graph.owner(current);
  }
  return result;
}
export function isTemplateSpecification(
  context: readonly string[],
  graph: TemplateScopeGraph,
  spend: (id: string) => void,
): boolean {
  return context.some((id) => {
    spend(id);
    return graph.template(id, spend);
  });
}
export function exposedParameterScope(
  context: readonly string[],
  ownerTemplate: string,
  graph: TemplateScopeGraph,
  spend: (id: string) => void,
): TemplateScopeDecision {
  if (context.includes(ownerTemplate)) return 'allowed';
  const templates = context.filter((id) => {
    spend(id);
    return graph.template(id, spend);
  });
  if (!templates.length) return 'forbidden';
  if (graph.classifier(ownerTemplate))
    for (const candidate of templates) {
      spend(candidate);
      if (graph.classifier(candidate) && graph.ancestors(candidate, spend).includes(ownerTemplate))
        return 'allowed';
    }
  if (
    !graph.classifier(ownerTemplate) ||
    templates.some((id) => !graph.classifier(id)) ||
    context.some((id) => graph.deferredNamespaceAccess(id, spend))
  )
    return 'unsupported';
  return 'forbidden';
}
