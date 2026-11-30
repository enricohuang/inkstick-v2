import type { GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import { edgeViewNotation } from './edges.js';
import type { GraphLayout, PlacedEdge, PlacedNode } from './graph.js';
import { interfaceSymbol } from './interface-symbol.js';
import { expanded, routeOrthogonal, segmentCrossesBox, type Rectangle } from './orthogonal-routing.js';
import { classifierBody } from './templates.js';

type Member = { edgeIndex: number; end: 'source' | 'target' };
export interface InheritanceGroup {
  parent: string;
  members: Member[];
  tip: Point;
  junction: Point;
}

const triangular = new Set(['triangle', 'triangle-bar', 'triangle-dots']);
const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

function towardParent({ points }: PlacedEdge, end: Member['end']): readonly Point[] {
  return end === 'target' ? points : [...points].reverse();
}

function available(node: PlacedNode): boolean {
  return !node.hasChildren && !node.compactSymbol && !interfaceSymbol(node.node) && !node.node.descriptionShape
    && node.node.kind !== 'actor';
}

function validRoute(layout: GraphLayout, branch: readonly Point[]): boolean {
  return branch.every(({ x, y }) => x >= 0 && y >= 0 && x <= layout.width && y <= layout.height);
}

/** PlantUML Class, “Grouping inheritance arrow heads”. The threshold
 * counts visible and hidden relationships in the layout projection. UML
 * 2.5.1 §9.2.4.2 allows a shared target for multiple Generalizations.
 * Each graph edge keeps its semantic endpoints and its complete route.
 * https://plantuml.com/class-diagram#grouping-inheritance-arrow-heads
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function placeInheritanceReceptions(diagram: GraphDiagram, layout: GraphLayout): void {
  const threshold = diagram.layoutOptions?.groupInheritance ?? 1;
  if (threshold < 2) return;
  const nodes = new Map(layout.nodes.map(node => [node.node.id, node]));
  const occupied = new Set([
    ...layout.qualifiers ?? [], ...layout.interfaceGlyphs ?? [],
    ...layout.noteAnchors ?? [], ...layout.noteLinks ?? [], ...layout.associationClassLinks ?? [],
  ].map(entry => entry.edgeIndex));
  const candidates = new Map<string, Member[]>();
  for (const [edgeIndex, placed] of layout.edges.entries()) {
    const { edge } = placed;
    if (placed.derived || edge.from === edge.to || edge.inheritanceGrouping === 'separate' || edge.labelPlacement === 'node' || edge.interfaces
      || edge.style?.parallel || edge.endAdornments || occupied.has(edgeIndex)) continue;
    const notation = edgeViewNotation(edge, nodes.get(edge.to)?.node);
    for (const end of ['source', 'target'] as const) {
      const parent = end === 'source' ? edge.from : edge.to;
      const member = end === 'source' ? edge.fromMember : edge.toMember;
      const placedParent = nodes.get(parent);
      if (!placedParent || !available(placedParent) || member || !triangular.has(notation[end])) continue;
      const group = candidates.get(parent) ?? [];
      group.push({ edgeIndex, end });
      candidates.set(parent, group);
    }
  }
  const reserved = new Set<number>();
  for (const [parent, members] of candidates) {
    const remaining = members.filter(member => !reserved.has(member.edgeIndex));
    if (remaining.length < threshold) continue;
    const group = fitReception(layout, nodes, parent, remaining);
    if (!group) continue;
    (layout.inheritanceGroups ??= []).push(group);
    const index = layout.inheritanceGroups.length - 1;
    for (const member of remaining) {
      layout.edges[member.edgeIndex]!.inheritanceGroup = { index, end: member.end };
      reserved.add(member.edgeIndex);
    }
  }
}

function fitReception(layout: GraphLayout, nodes: Map<string, PlacedNode>, parent: string, members: Member[]): InheritanceGroup | undefined {
  const routes = members.map(({ edgeIndex, end }) => towardParent(layout.edges[edgeIndex]!, end));
  if (routes.some(route => route.length < 2)) return;
  const owner = nodes.get(parent)!;
  const bounds = classifierBody(owner);
  const avoid = new Set([parent]);
  for (const { edgeIndex, end } of members) {
    const { edge } = layout.edges[edgeIndex]!;
    for (const id of [parent, (end === 'source' ? edge.to : edge.from).split('.', 1)[0]!])
      for (let scope = nodes.get(id)?.node.parent; scope; scope = nodes.get(scope)?.node.parent) avoid.add(scope);
  }
  const margin = 5 + Math.max(2, ...members.map(({ edgeIndex }) => layout.edges[edgeIndex]!.edge.style?.width ?? 2)) / 2;
  const boxes: Rectangle[] = [
    ...layout.nodes.flatMap(node => {
      if (!avoid.has(node.node.id)) return [node];
      if (node !== owner && node.headerHeight) return [{ ...node, height: node.headerHeight }];
      return [];
    }),
    ...layout.nodes.flatMap(node => node.ports.flatMap(port => [port, ...(port.caption ? [port.caption] : [])])),
    ...layout.edges.flatMap(edge => edge.labels), ...layout.qualifiers ?? [],
    ...(layout.interfaceGlyphs ?? []).map(glyph => glyph.bounds),
  ].map(box => expanded(box, margin));
  // The parent and each child keep their measured reception. Try a face
  // already used by a member and require a clear corridor for every branch.
  const protectedParent = expanded(owner, margin);
  for (const route of routes) {
    const naturalTip = route.at(-1)!;
    const approach = route.at(-2)!;
    const horizontal = Math.abs(naturalTip.x - approach.x) >= Math.abs(naturalTip.y - approach.y);
    const axis = horizontal ? 'x' : 'y';
    const sign = Math.sign(approach[axis] - naturalTip[axis]);
    if (!sign) continue;
    const tip = horizontal
      ? { x: naturalTip.x, y: bounds.y + bounds.height / 2 }
      : { x: owner.x + bounds.width / 2, y: naturalTip.y };
    for (const length of [46, 32, 62]) {
      const junction = { ...tip, [axis]: tip[axis] + sign * length };
      if (!validRoute(layout, [tip, junction]) || boxes.some(box => segmentCrossesBox(tip, junction, box))) continue;
      const branches: Point[][] = [];
      for (const [index, route] of routes.entries()) {
        const start = route[0]!;
        const lead = route.find(point => !samePoint(start, point));
        if (!lead) break;
        const edge = layout.edges[members[index]!.edgeIndex]!.edge;
        const childId = (members[index]!.end === 'source' ? edge.to : edge.from).split('.', 1)[0]!;
        const child = nodes.get(childId);
        if (!child) break;
        const distance = Math.hypot(lead.x - start.x, lead.y - start.y);
        const scale = (margin + 6) / distance;
        const stub = { x: start.x + (lead.x - start.x) * scale, y: start.y + (lead.y - start.y) * scale };
        const obstacles = [protectedParent, ...boxes];
        const childBounds = { ...expanded(child, margin) };
        const blocksLead = obstacles.some(box => !samePoint(box, childBounds) && segmentCrossesBox(start, stub, box));
        if (blocksLead) break;
        const branch = routeOrthogonal(stub, junction, obstacles);
        if (!branch || !validRoute(layout, [start, ...branch])) break;
        branches.push([start, ...branch, tip]);
      }
      if (branches.length !== members.length) continue;
      for (const [index, { edgeIndex, end }] of members.entries()) {
        const route = branches[index]!;
        layout.edges[edgeIndex]!.points = end === 'target' ? route : route.reverse();
      }
      return { parent, members, tip, junction };
    }
  }
}

export function inheritanceBranch(placed: PlacedEdge, group: InheritanceGroup): Point[] {
  const junction = placed.points.findIndex(point => samePoint(point, group.junction));
  if (junction < 0) return placed.points;
  return placed.inheritanceGroup?.end === 'source' ? placed.points.slice(junction) : placed.points.slice(0, junction + 1);
}
