import type { DiagramNode, Style, StyleRule } from '../model.js';
import { nodeNotation } from '../classifier-symbols.js';
import { nodeStereotypes } from '../stereotypes.js';
import { matchingStyleRules } from '../style-matching.js';
import { boxCorners, cornerBoxContact, hasBoxCorners, type CornerBox } from './corners.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { classifierBody } from './templates.js';

export function classifierBoxOwner(node: DiagramNode): boolean {
  return !node.descriptionShape && !node.containerShape && !node.classifierSymbol &&
    (node.kind === 'part' || nodeNotation(node) === 'classifier-box');
}

export function applyClassifierShape(node: DiagramNode, rules: readonly StyleRule[]): DiagramNode {
  if (!classifierBoxOwner(node) || !rules.length) return node;
  const shape: Pick<Style, 'cornerCut' | 'cornerRadius' | 'shadow'> = {};
  const labels = nodeStereotypes(node), classes = node.styleClasses ?? [];
  const names = [...labels, ...classes];
  const matches = matchingStyleRules(rules, {
    id: node.id, kind: node.kind, notation: node.kind === 'part' ? undefined : 'classifier-box',
    stereotypes: names, stereotypeLabels: labels, stereotypeOrder: names, styleClasses: classes,
  });
  for (const { style } of matches) {
    if ('cornerRadius' in style && style.cornerRadius !== undefined) shape.cornerRadius = style.cornerRadius;
    if ('cornerCut' in style && style.cornerCut !== undefined) shape.cornerCut = style.cornerCut;
    if ('shadow' in style && style.shadow !== undefined) shape.shadow = style.shadow;
  }
  return Object.keys(shape).length ? { ...node, style: { ...shape, ...node.style } } : node;
}

export function classifierCornerInset(node: DiagramNode, measured: Pick<CornerBox, 'width' | 'height'>): number {
  if (!classifierBoxOwner(node) || !hasBoxCorners(node.style)) return 0;
  const { radius, cut } = boxCorners(measured, node.style);
  return cut || radius;
}

/** Refit visible ends after the template-body pass. UML 2.5.1
 * §11.3.4 draws ports on the classifier boundary, and §7.3.4
 * superimposes the template signature. Use the placed body wall for
 * its ports and preserve explicit member and qualifier ownership.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function fitClassifierCornerReceptions(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const placed = new Map(nodes.filter(({ node }) => classifierBoxOwner(node) && hasBoxCorners(node.style))
    .map(owner => [owner.node.id, owner]));
  if (!placed.size) return;
  const portShifts = new Map<string, { x: number; y: number }>();
  for (const owner of placed.values()) {
    const body = { x: owner.x, ...classifierBody(owner) };
    const corners = boxCorners(body, owner.node.style);
    if (!corners.radius && !corners.cut) continue;
    for (const port of owner.ports) {
      const horizontal = port.side === 'east' || port.side === 'west';
      const axis = horizontal ? port.y + port.height / 2 : port.x + port.width / 2;
      const contact = cornerBoxContact(body, corners, port.side, axis);
      const wall = cornerBoxContact(body, { radius: 0, cut: 0 }, port.side, axis);
      const dx = contact.x - wall.x, dy = contact.y - wall.y;
      if (dx === 0 && dy === 0) continue;
      port.x += dx;
      port.y += dy;
      if (port.caption) {
        port.caption.x += dx;
        port.caption.y += dy;
      }
      portShifts.set(`${owner.node.id}.${port.id}`, { x: dx, y: dy });
    }
  }
  for (const { edge, points } of edges) {
    if (points.length < 2) continue;
    for (const end of ['from', 'to'] as const) {
      const from = end === 'from';
      const endpoint = edge[end], tip = points.at(from ? 0 : -1)!, adjacent = points.at(from ? 1 : -2)!;
      const owner = placed.get(endpoint), port = portShifts.get(endpoint);
      if (port) {
        moveOrthogonalEnd(points, end, { x: tip.x + port.x, y: tip.y + port.y });
        continue;
      }
      if (!owner || (from ? edge.fromMember || edge.fromEntry || edge.sourceQualifiers?.length
        : edge.toMember || edge.toEntry || edge.targetQualifiers?.length)) continue;
      const body = { x: owner.x, ...classifierBody(owner) };
      const corners = boxCorners(body, owner.node.style);
      if (!corners.radius && !corners.cut) continue;
      const horizontal = Math.abs(tip.y - adjacent.y) < 0.01;
      const side = horizontal ? adjacent.x < body.x + body.width / 2 ? 'west' : 'east'
        : adjacent.y < body.y + body.height / 2 ? 'north' : 'south';
      moveOrthogonalEnd(points, end, cornerBoxContact(body, corners, side, horizontal ? tip.y : tip.x));
    }
  }
}
