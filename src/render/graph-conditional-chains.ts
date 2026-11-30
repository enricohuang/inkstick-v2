import type { ElkNode } from 'elkjs/lib/elk-api.js';
import { conditionalLayout } from '../conditional-chains.js';
import type { DiagramEdge, GraphDiagram } from '../model.js';

/** PlantUML Activity “Several tests (horizontal mode)” and “Several
 * tests (vertical mode)”. A measured scope can use its own rank axis.
 * These scopes carry original predicates and fallback routes through
 * the usual provider and disappear when placement is flattened.
 * https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode
 * https://plantuml.com/activity-diagram-beta#several-tests-vertical-mode */
export function groupConditionalPredicates(root: ElkNode, diagram: GraphDiagram, ids: ReadonlyMap<string, string>): Set<string> {
  const wrappers = new Set<string>();
  if (!diagram.conditionalChains?.length) return wrappers;
  const owners = new Map<string, ElkNode>();
  const nodes = new Map<string, ElkNode>();
  const pending = [root];
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const owner = pending[cursor]!;
    for (const child of owner.children ?? []) {
      owners.set(child.id, owner);
      nodes.set(child.id, child);
      if (child.children?.length) pending.push(child);
    }
  }

  const outgoing = new Map<string, DiagramEdge[]>();
  for (const edge of diagram.edges) {
    if (edge.kind !== 'control-flow' || edge.rankConstraint === false) continue;
    const flows = outgoing.get(edge.from) ?? [];
    flows.push(edge);
    outgoing.set(edge.from, flows);
  }

  for (const [index, chain] of diagram.conditionalChains.entries()) {
    const predicates = chain.decisions.map(id => ids.get(id));
    const owner = predicates[0] === undefined ? undefined : owners.get(predicates[0]);
    if (!owner || predicates.some(id => id === undefined || owners.get(id) !== owner)) continue;
    const direction = conditionalLayout(diagram, chain) === 'vertical' ? 'down' : 'right';
    // Hidden predicates, unranked fallbacks and explicit direction
    // overrides can take away the constraint needed by this scope.
    if (chain.decisions.slice(1).some((id, previous) => {
      const links = outgoing.get(chain.decisions[previous]!)?.filter(edge => edge.to === id) ?? [];
      return links.length === 0 || links.some(edge => edge.layout && edge.layout.direction !== direction);
    })) continue;

    const selected = new Set(predicates);
    const id = `conditional-chain-${index}`;
    const wrapper: ElkNode = {
      id,
      children: predicates.map(id => nodes.get(id!)!),
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction.toUpperCase(),
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.padding': '[top=12,left=12,bottom=12,right=12]',
        'elk.layered.spacing.nodeNodeBetweenLayers': root.layoutOptions?.['elk.layered.spacing.nodeNodeBetweenLayers'] ?? '80',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.randomSeed': String(diagram.seed),
      },
    };
    owner.children = owner.children!.flatMap(child =>
      child.id === predicates[0] ? [wrapper] : selected.has(child.id) ? [] : [child]);
    wrappers.add(id);
  }
  return wrappers;
}
