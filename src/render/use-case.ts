import type { DiagramNode } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';
import { actorGeometry, drawActor } from './actor.js';
import { peopleStencil } from './people-stencil.js';

const { headY, headRadius, armY, armReach, labelTop: actorLabelTop } = actorGeometry;

export function measureUseCase(
  node: DiagramNode, header: PlacedNode['header'], text: TextMetrics,
): Pick<PlacedNode, 'node' | 'header' | 'width' | 'height' | 'headerHeight' | 'compartments'> {
  const actor = node.kind === 'actor';
  const width = Math.max(actor ? 78 : 144, ...header.map(row => text.measure(row.text) * (actor ? 1 : 1.2) + 36));
  const height = header.length * LINE_HEIGHT + (actor ? actorLabelTop + 6 : 42);
  return { node, header, width, height, headerHeight: height, compartments: [] };
}

export function drawUseCase(canvas: DrawingSurface, node: PlacedNode): void {
  const { id, kind } = node.node;
  const { x, y, width, height } = node;
  const centerX = x + width / 2;
  const actor = kind === 'actor';
  const subject = kind === 'system';
  canvas.group(`data-node="${escapeXml(id)}" data-kind="${kind}" data-use-case-symbol="${subject ? 'subject' : kind}"`, () => {
    // OMG UML 2.5.1 §18.1.4 defines the use case ellipse, Actor icon and
    // the separate subject boundary. Graphic containment depicts applicability.
    if (subject) canvas.rectangle(x, y, width, height, id);
    else if (actor) drawActor(canvas, centerX, y, id);
    else canvas.ellipse({ x: centerX, y: y + height / 2 }, width, height, id);
    const captionTop = subject ? y + 10 : actor ? y + actorLabelTop : y + (height - node.header.length * LINE_HEIGHT) / 2;
    node.header.forEach(({ text }, index) => canvas.text(text, subject ? x + 20 : centerX, captionTop + index * LINE_HEIGHT,
      undefined, subject ? 'left' : 'center'));
  }, node.node.link, node);
}

export function fitUseCaseEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const shapes = new Map(nodes.filter(({ node }) => node.kind === 'actor' ||
    node.kind === 'usecase' && !node.descriptionShape || peopleStencil(node.descriptionShape))
    .map(node => [node.node.id, node]));
  if (!shapes.size) return;
  for (const edge of edges) for (const end of ['from', 'to'] as const) {
    const node = shapes.get(edge.edge[end]);
    if (!node) continue;
    const points = end === 'from' ? edge.points : [...edge.points].reverse();
    const first = points[0]!;
    const nextIndex = points.findIndex(point => point.x !== first.x || point.y !== first.y);
    if (nextIndex < 0) continue;
    const next = points[nextIndex]!;
    const horizontal = Math.abs(first.y - next.y) <= Math.abs(first.x - next.x);
    const stencil = peopleStencil(node.node.descriptionShape);
    const entrance = node.node.kind === 'actor' || stencil
      ? actorEntrance(node, first, next, horizontal, stencil) : [ellipseEntrance(node, first, horizontal)];
    const route = [...entrance, ...points.slice(nextIndex)];
    edge.points = end === 'from' ? route : route.reverse();
  }
}

function ellipseEntrance(node: PlacedNode, point: Point, horizontal: boolean): Point {
  const rx = node.width / 2;
  const ry = node.height / 2;
  const center = { x: node.x + rx, y: node.y + ry };
  // Intersect the incoming orthogonal run with the ellipse. Keeping the
  // perpendicular coordinate retains the authored direction and route bends.
  return horizontal
    ? { x: center.x + (Math.sign(point.x - center.x) || 1) * rx * projection((point.y - center.y) / ry), y: point.y }
    : { x: point.x, y: center.y + (Math.sign(point.y - center.y) || 1) * ry * projection((point.x - center.x) / rx) };
}

function projection(ratio: number): number {
  return Math.sqrt(Math.max(0, 1 - ratio ** 2));
}

function actorEntrance(node: PlacedNode, first: Point, next: Point, horizontal: boolean, body?: { width: number; height: number }): Point[] {
  const center = node.x + node.width / 2;
  if (!horizontal && next.y < first.y) {
    const tip = { x: center, y: node.y + (body ? 0 : headY - headRadius) };
    return [tip, { x: tip.x, y: next.y }];
  }
  const side = horizontal ? Math.sign(next.x - first.x) : next.x >= center ? 1 : -1;
  const tip = { x: center + side * (body ? body.width / 2 : armReach), y: node.y + (body ? body.height / 2 : armY) };
  if (horizontal) return [tip, { x: next.x, y: tip.y }];
  // A route from below goes around the caption before reaching the actor.
  const clearX = side > 0 ? node.x + node.width + 10 : node.x - 10;
  return [tip, { x: clearX, y: tip.y }, { x: clearX, y: next.y }];
}
