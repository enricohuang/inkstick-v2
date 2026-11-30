import type { GraphDiagram } from '../model.js';
import { stateBoundaryOwners, stateSymbol, stateSymbolDefinitions } from '../state-symbols.js';
import type { Point } from './canvas.js';
import type { GraphLayout, PlacedEdge, PlacedNode } from './graph.js';
import { memberCompartmentHeight } from './members.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { expanded, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { stateStencilWidth } from './state-display-stencils.js';

type Side = 'west' | 'east';
type CaptionDemand = Record<Side, number> & { height: number };
type Measured = Pick<PlacedNode, 'node' | 'width' | 'height'>;
const gap = 24;

/** Measure the captions before packing the interior. The selected
 * provider receives room beside the content in each boundary column. */
export function stateBoundaryDemand(diagram: GraphDiagram, measured: readonly Measured[]): Map<string, CaptionDemand> {
  const owners = stateBoundaryOwners(diagram);
  const columns = new Map<string, CaptionDemand>();
  const heights = new Map<string, Record<Side, number>>();
  for (const { node, width, height } of measured) {
    const owner = owners.get(node.id);
    if (!owner) continue;
    const side = stateSymbolDefinitions[stateSymbol(node)!].side;
    const demand = columns.get(owner) ?? { west: 0, east: 0, height: 0 };
    const heightBySide = heights.get(owner) ?? { west: 0, east: 0 };
    demand[side] = Math.max(demand[side], width + gap);
    heightBySide[side] += height + gap;
    demand.height = Math.max(heightBySide.west, heightBySide.east);
    heights.set(owner, heightBySide);
    columns.set(owner, demand);
  }
  return columns;
}

type OwnedGlyph = { placed: PlacedNode; owner: string; half: number; center: Point };

/** UML 2.5.1 §14.2.4.6 places entry and exit points on a State
 * boundary. PlantUML State display stencils use the same visual anchor.
 * A Region or presentation frame can supply the nearest drawn border
 * without replacing the authored owner or semantic transition ends.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/state-diagram */
export function placeStateBoundaries(diagram: GraphDiagram, layout: GraphLayout): void {
  const owners = stateBoundaryOwners(diagram);
  if (!owners.size) return;
  const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
  const glyphs = new Map<string, OwnedGlyph>();
  const cursor = new Map<string, Record<Side, number>>();
  for (const placed of layout.nodes) {
    const parentId = owners.get(placed.node.id);
    if (!parentId) continue;
    const owner = byId.get(parentId);
    if (!owner) continue;
    const side = stateSymbolDefinitions[stateSymbol(placed.node)!].side;
    const top = owner.y + owner.headerHeight + owner.compartments.reduce((sum, rows) => sum + memberCompartmentHeight(rows), 0) + gap;
    const next = cursor.get(parentId) ?? { west: top, east: top };
    placed.stateBoundary = side;
    placed.x = side === 'west' ? owner.x : owner.x + owner.width - placed.width;
    placed.y = next[side];
    next[side] += placed.height + gap;
    cursor.set(parentId, next);
    const x = side === 'west' ? owner.x : owner.x + owner.width;
    const half = placed.node.stateNotation ? stateStencilWidth(placed.node.stateNotation) / 2 : 15;
    const y = placed.y + (placed.node.stateNotation ? 10 : 15);
    glyphs.set(placed.node.id, { placed, owner: parentId, half, center: { x, y } });
    layout.width = Math.max(layout.width, Math.ceil(x + half + 10));
    layout.height = Math.max(layout.height, Math.ceil(placed.y + placed.height + 10));
  }
  for (const [index, edge] of layout.edges.entries()) {
    const from = glyphs.get(edge.edge.from), to = glyphs.get(edge.edge.to);
    if ((!from && !to) || edge.points.length < 2) continue;
    attachBoundaryRoute(layout, byId, edge, index, from, to);
  }
}

function attachBoundaryRoute(layout: GraphLayout, nodes: Map<string, PlacedNode>, placed: PlacedEdge, index: number,
  from: OwnedGlyph | undefined, to: OwnedGlyph | undefined): void {
  const ancestors = (id: string): Set<string> => {
    const chain = new Set<string>();
    for (let parent = nodes.get(id)?.node.parent; parent && !chain.has(parent); parent = nodes.get(parent)?.node.parent)
      chain.add(parent);
    return chain;
  };
  const fromAncestors = ancestors(placed.edge.from), toAncestors = ancestors(placed.edge.to);
  const contact = (glyph: OwnedGlyph, inside: boolean) => {
    const sign = (glyph.placed.stateBoundary === 'west' ? -1 : 1) * (inside ? -1 : 1);
    return {
      tip: { x: glyph.center.x + sign * glyph.half, y: glyph.center.y },
      lead: { x: glyph.center.x + sign * (glyph.half + 18), y: glyph.center.y },
    };
  };
  const start = from ? contact(from, toAncestors.has(from.owner)) : { tip: placed.points[0]!, lead: placed.points[1]! };
  const end = to ? contact(to, fromAncestors.has(to.owner)) : { tip: placed.points.at(-1)!, lead: placed.points.at(-2)! };
  const obstacles = layout.nodes.flatMap((node): Rectangle[] => {
    if (node.node.id === placed.edge.from || node.node.id === placed.edge.to) return [];
    if (fromAncestors.has(node.node.id) || toAncestors.has(node.node.id) || node.regionArea)
      return node.headerHeight ? [expanded({ ...node, height: node.headerHeight }, 4)] : [];
    return [expanded(node, 4)];
  });
  obstacles.push(...layout.edges.flatMap(edge => edge.labels.map(label => expanded(label, 4))));

  // A leader keeps its original contact, even when the boundary glyph
  // moves across a measured Region. Route to each preserved waypoint.
  const contacts = (layout.noteAnchors ?? []).filter(anchor => anchor.edgeIndex === index).map(anchor => anchor.point);
  const waypoints = [start.lead, ...contacts, end.lead];
  const route = [start.tip];
  for (let i = 1; i < waypoints.length; i++) {
    const section = routeOrthogonal(waypoints[i - 1]!, waypoints[i]!, obstacles);
    if (!section) {
      if (from) moveOrthogonalEnd(placed.points, 'from', start.tip);
      if (to) moveOrthogonalEnd(placed.points, 'to', end.tip);
      return;
    }
    route.push(...section);
  }
  placed.points = simplifyRoute([...route, end.tip]);
}
