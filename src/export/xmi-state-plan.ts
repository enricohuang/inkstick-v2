import type { DiagramNode, GraphDiagram, NodeKind } from '../model.js';
import { xmiIdentity } from './xmi-types.js';

export interface StateXmiRegion {
  id: string;
  owner?: string;
  node?: DiagramNode;
  vertices: DiagramNode[];
}

/** UML 2.4.1 Superstructure §§15.3.10 and 15.3.14.
 * Region identity comes from containment. The common containing carrier
 * owns a Transition regardless of the separator layout or arrow direction. */
export function planStateXmi(model: GraphDiagram) {
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  const vertices = model.nodes.filter(node => node.kind !== 'group' && node.kind !== 'region' && node.kind !== 'note');
  const regions: StateXmiRegion[] = [];
  const regionsByOwner = new Map<string | undefined, StateXmiRegion[]>();
  const vertexRegions = new Map<string, StateXmiRegion>();
  const connectionOwners = new Map<string, string | undefined>();
  const nearest = (node: DiagramNode, kinds: readonly NodeKind[]): DiagramNode | undefined => {
    let id = node.parent;
    while (id) {
      const parent = nodes.get(id)!;
      if (kinds.includes(parent.kind)) return parent;
      id = parent.parent;
    }
    return undefined;
  };
  const add = (region: StateXmiRegion) => {
    regions.push(region);
    const siblings = regionsByOwner.get(region.owner) ?? [];
    siblings.push(region);
    regionsByOwner.set(region.owner, siblings);
    return region;
  };
  const explicit = new Map(model.nodes.filter(node => node.kind === 'region').map(node => [
    node.id, add({ id: xmiIdentity('region', 'node:' + node.id), owner: nearest(node, ['state'])?.id, node, vertices: [] }),
  ]));
  const implicit = new Map<string | undefined, StateXmiRegion>();
  const sequential = (owner: string | undefined) => {
    const existing = implicit.get(owner);
    if (existing) return existing;
    const id = xmiIdentity('region', owner === undefined ? 'implicit:machine' : 'implicit:state:' + owner);
    const region = add({ id, owner, vertices: [] });
    implicit.set(owner, region);
    return region;
  };
  for (const node of vertices) {
    if (node.kind === 'entry-point' || node.kind === 'exit-point') {
      connectionOwners.set(node.id, nearest(node, ['state'])?.id);
      continue;
    }
    const parent = nearest(node, ['state', 'region']);
    const region = parent?.kind === 'region' ? explicit.get(parent.id)! : sequential(parent?.id);
    region.vertices.push(node);
    vertexRegions.set(node.id, region);
  }
  for (const owner of connectionOwners.values()) if (!regionsByOwner.has(owner)) sequential(owner);
  for (const node of vertices) {
    if (node.kind === 'state' && node.container && !regionsByOwner.has(node.id)) sequential(node.id);
  }
  if (!regionsByOwner.has(undefined)) sequential(undefined);

  const chain = (id: string) => {
    const result = new Set<StateXmiRegion>();
    let region = vertexRegions.get(id);
    if (connectionOwners.has(id)) {
      const owner = connectionOwners.get(id);
      for (const region of regionsByOwner.get(owner) ?? []) result.add(region);
      region = owner === undefined ? undefined : vertexRegions.get(owner);
    }
    while (region) {
      result.add(region);
      region = region.owner === undefined ? undefined : vertexRegions.get(region.owner);
    }
    return result;
  };
  const transitionRegion = (from: string, to: string) => {
    const targets = chain(to);
    return [...chain(from)].find(region => targets.has(region));
  };
  return { nodes, vertices, regions, regionsByOwner, vertexRegions, connectionOwners, nearest, transitionRegion };
}
