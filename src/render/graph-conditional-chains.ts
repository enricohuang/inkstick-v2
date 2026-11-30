import type { ElkNode } from 'elkjs/lib/elk-api.js';
import { conditionalLayout } from '../conditional-chains.js';
import type { ConditionalChain, DiagramEdge, Direction, GraphDiagram } from '../model.js';
import { routeMeasuredEdges } from './measured-edge-routes.js';

interface ConditionalUnits {
  wrappers: Set<string>;
  verticalRows: Map<string, Map<string, string>>;
}

function conditionalFlows(diagram: GraphDiagram) {
  const outgoing = new Map<string, DiagramEdge[]>();
  const incoming = new Map<string, Set<string>>();
  const kinds = new Map(diagram.nodes.map(node => [node.id, node.kind]));
  for (const edge of diagram.edges) {
    if (edge.kind !== 'control-flow' && edge.kind !== 'object-flow') continue;
    const sources = incoming.get(edge.to) ?? new Set<string>();
    sources.add(edge.from);
    incoming.set(edge.to, sources);
    if (edge.rankConstraint === false) continue;
    const flows = outgoing.get(edge.from) ?? [];
    flows.push(edge);
    outgoing.set(edge.from, flows);
  }
  return { outgoing, incoming, kinds };
}

function hasRankedFallbacks(chain: ConditionalChain, flows: ReturnType<typeof conditionalFlows>, direction: Direction): boolean {
  return chain.decisions.slice(1).every((id, previous) => {
    const links = flows.outgoing.get(chain.decisions[previous]!)?.filter(edge => edge.kind === 'control-flow' && edge.to === id) ?? [];
    return links.length > 0 && links.every(edge => !edge.layout || edge.layout.direction === direction);
  });
}

function branchEntries(predicate: string, flows: ReturnType<typeof conditionalFlows>, direction: Direction): Set<string> {
  const targets = new Set<string>();
  for (const edge of flows.outgoing.get(predicate) ?? []) {
    const kind = flows.kinds.get(edge.to);
    if (flows.incoming.get(edge.to)?.size === 1 &&
      kind !== 'decision' && kind !== 'merge' && kind !== 'initial' &&
      (!edge.layout || edge.layout.direction === direction)) targets.add(edge.to);
  }
  return targets;
}

/** PlantUML Activity “Several tests (horizontal mode)” and “Several
 * tests (vertical mode)”. A measured scope can use its own rank axis.
 * These scopes carry original predicates and fallback routes through
 * the usual provider and disappear when placement is flattened.
 * https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode
 * https://plantuml.com/activity-diagram-beta#several-tests-vertical-mode */
export function groupConditionalPredicates(root: ElkNode, diagram: GraphDiagram, ids: ReadonlyMap<string, string>): ConditionalUnits {
  const units: ConditionalUnits = { wrappers: new Set(), verticalRows: new Map() };
  if (!diagram.conditionalChains?.length) return units;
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

  const flows = conditionalFlows(diagram);

  for (const [index, chain] of diagram.conditionalChains.entries()) {
    const predicates = chain.decisions.map(id => ids.get(id));
    const owner = predicates[0] === undefined ? undefined : owners.get(predicates[0]);
    if (!owner || predicates.some(id => id === undefined || owners.get(id) !== owner)) continue;
    const direction = conditionalLayout(diagram, chain) === 'vertical' ? 'down' : 'right';
    // Hidden predicates, unranked fallbacks and explicit direction
    // overrides can take away the constraint needed by this scope.
    if (!hasRankedFallbacks(chain, flows, direction)) continue;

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
    if (direction === 'down') {
      // A branch entry with one semantic predecessor can share its
      // predicate's row. Leave continuation and shared entry nodes in
      // their ordinary scope, independent of the chosen drawing.
      const children = wrapper.children!.map((predicate, position) => {
        const arms = [...branchEntries(chain.decisions[position]!, flows, 'right')].flatMap(id => {
          const target = ids.get(id);
          return target && owners.get(target) === owner && !selected.has(target) ? [nodes.get(target)!] : [];
        });
        return [predicate, ...arms];
      });
      if (children.some(row => row.length > 1)) {
        const rowPredicates = new Map<string, string>();
        wrapper.children = children.map((row, position) => {
          const id = `${wrapper.id}-row-${position}`;
          row.forEach(node => selected.add(node.id));
          rowPredicates.set(id, row[0]!.id);
          units.wrappers.add(id);
          return { id, children: row, layoutOptions: { ...wrapper.layoutOptions, 'elk.direction': 'RIGHT' } };
        });
        units.verticalRows.set(id, rowPredicates);
      }
    }
    owner.children = owner.children!.flatMap(child =>
      child.id === predicates[0] ? [wrapper] : selected.has(child.id) ? [] : [child]);
    units.wrappers.add(id);
  }
  return units;
}

/** Align the measured predicate centers across rows of different widths.
 * The row receives elbow and caption measurements from its usual provider.
 * Preserve those routes while using the same predicate axis for fallbacks.
 * https://plantuml.com/activity-diagram-beta#several-tests-vertical-mode */
export function packVerticalConditionalRows(scope: ElkNode, units: ConditionalUnits): ElkNode | undefined {
  const predicates = units.verticalRows.get(scope.id);
  if (!predicates) return;
  const children = scope.children!;
  const centers = children.map(row => {
    const predicate = row.children!.find(node => node.id === predicates.get(row.id))!;
    return (predicate.x ?? 0) + (predicate.width ?? 0) / 2;
  });
  const padding = 12;
  const axis = padding + Math.max(...centers);
  const rankGap = Number(scope.layoutOptions?.['elk.layered.spacing.nodeNodeBetweenLayers'] ?? 80);
  const rowById = new Map(children.map((row, index) => [row.id, index]));
  const gaps = children.map(() => rankGap);
  for (const edge of scope.edges ?? []) {
    const from = rowById.get(edge.sources[0]!)!;
    if (rowById.get(edge.targets[0]!) === from + 1)
      for (const label of edge.labels ?? []) gaps[from] = Math.max(gaps[from]!, (label.height ?? 0) + 24);
  }
  let y = padding;
  const rows = children.map((row, index) => {
    const placed = { ...row, x: axis - centers[index]!, y };
    y += (row.height ?? 0) + (index === children.length - 1 ? 0 : gaps[index]!);
    return placed;
  });
  let width = Math.max(...rows.map(row => row.x + (row.width ?? 0))) + padding;
  const edges = routeMeasuredEdges(scope.edges ?? [], rows).map(edge => {
    const source = rowById.get(edge.sources[0]!)!, target = rowById.get(edge.targets[0]!)!;
    if (target !== source + 1) return edge;
    const start = { x: axis, y: rows[source]!.y + (rows[source]!.height ?? 0) };
    const end = { x: axis, y: rows[target]!.y };
    const labels = edge.labels?.map(label => {
      const x = axis + padding;
      width = Math.max(width, x + (label.width ?? 0) + padding);
      return { ...label, x, y: (start.y + end.y - (label.height ?? 0)) / 2 };
    });
    return { ...edge, sections: [{ id: edge.id + '-section', startPoint: start, endPoint: end }], labels };
  });
  return { ...scope, width, height: y + padding, children: rows, edges };
}


export interface ConditionalLaneTracks {
  predicates: Set<string>;
  order: Map<string, { chain: number; position: number }>;
}

/** PlantUML Activity horizontal and vertical tests are a view preference.
 * UML 2.5.1 §15.6.4.1 depicts partition lanes as the owning band. A shared
 * rank aligns eligible cells without moving an activity into another lane.
 * https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function conditionalLaneRanks(diagram: GraphDiagram, ranks: Map<string, string>, direction: Direction): ConditionalLaneTracks {
  const tracks: ConditionalLaneTracks = { predicates: new Set(), order: new Map() };
  if (!diagram.conditionalChains?.length) return tracks;
  const flows = conditionalFlows(diagram);
  const columns = direction === 'down' || direction === 'up';
  for (const [index, chain] of diagram.conditionalChains.entries()) {
    const vertical = conditionalLayout(diagram, chain) === 'vertical';
    if (chain.decisions.some(id => !ranks.has(id)) || !hasRankedFallbacks(chain, flows, vertical ? 'down' : 'right')) continue;
    const chainRank = ranks.get(chain.decisions[0]!)!;
    for (const [position, predicate] of chain.decisions.entries()) {
      if (vertical !== columns) {
        ranks.set(predicate, chainRank);
        tracks.order.set(predicate, { chain: index, position });
        continue;
      }
      tracks.predicates.add(predicate);
      const rank = ranks.get(predicate)!;
      for (const entry of branchEntries(predicate, flows, vertical ? 'right' : 'down'))
        if (ranks.has(entry)) ranks.set(entry, rank);
    }
  }
  return tracks;
}
