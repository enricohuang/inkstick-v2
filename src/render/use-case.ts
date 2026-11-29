import type { DiagramNode } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';
import { drawStyledCaption } from './styled-caption.js';
import { useCaseActorGeometry, drawActor } from './actor.js';
import { collectionsStencil } from './collections-stencil.js';
import { peopleStencil } from './people-stencil.js';

const { headY, headRadius, armY, armReach, labelTop: actorLabelTop } = useCaseActorGeometry;

export function measureUseCase(
  node: DiagramNode, header: PlacedNode['header'], text: TextMetrics,
): Pick<PlacedNode, 'node' | 'header' | 'width' | 'height' | 'headerHeight' | 'compartments'> {
  const actor = node.kind === 'actor';
  const headingWidth = Math.max(0, ...header.map(row => row.width ?? text.measure(row.text)));
  const headingHeight = captionRowsHeight(header);
  const headerHeight = headingHeight + 22;
  // UML 2.5.1 §18.1.4 places the Actor caption below its icon and the
  // Use Case caption inside the oval. Measure the selected font first
  // so each silhouette reserves space for the actual caption rows.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const width = actor ? Math.max(80, headingWidth + 20) : 1.25 * Math.max(144, headingWidth + 40);
  const height = actor ? 78 + headingHeight : Math.max(82, 1.4 * headerHeight);
  return { node, header, width, height, headerHeight, compartments: [] };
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
    const { background, fill } = node.node.style ?? {};
    if (subject) canvas.rectangle(x, y, width, height, id, false, { background, fill });
    else if (actor) drawActor(canvas, centerX, y, id, { useCase: true, paint: { background, fill } });
    else canvas.ellipse({ x: centerX, y: y + height / 2 }, width, height, id, false,
      { fill: background, fillStyle: fill }, node);
    let captionTop = subject ? y + 10 : actor ? y + actorLabelTop : y + (height - captionRowsHeight(node.header)) / 2;
    for (const row of node.header) {
      drawStyledCaption(canvas, row, subject ? x + 20 : x, x + width, captionTop, subject ? 'left' : 'center', background);
      captionTop += row.height ?? LINE_HEIGHT;
    }
  }, node.node.link, node);
}

export function fitUseCaseEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const shapes = new Map(nodes.filter(({ node }) => node.kind === 'actor' ||
    node.kind === 'usecase' && !node.descriptionShape ||
    node.descriptionShape === 'collections' || peopleStencil(node.descriptionShape))
    .map(node => [node.node.id, node]));
  if (!shapes.size) return;
  for (const edge of edges) {
    const original = edge.points;
    for (const end of ['from', 'to'] as const) {
      const node = shapes.get(edge.edge[end]);
      if (!node) continue;
      const points = end === 'from' ? edge.points : [...edge.points].reverse();
      const first = points[0]!;
      const nextIndex = points.findIndex(point => point.x !== first.x || point.y !== first.y);
      if (nextIndex < 0) continue;
      const next = points[nextIndex]!;
      const collections = node.node.descriptionShape === 'collections';
      const stencil = collections ? collectionsStencil : peopleStencil(node.node.descriptionShape);
      // The port-facing direction comes from the unmodified route. An
      // elbow inserted for the other collection changes the approach
      // segment next to the original endpoint.
      const approach = collections && end === 'to'
        ? [...original].reverse().find(point => point.x !== first.x || point.y !== first.y) ?? next
        : next;
      const horizontal = Math.abs(first.y - approach.y) <= Math.abs(first.x - approach.x);
      const entrance = node.node.kind === 'actor' || stencil
        ? externalCaptionEntrance(node, first, next, horizontal, stencil, approach) : [ellipseEntrance(node, first, horizontal)];
      const routed = [...entrance, ...points.slice(nextIndex)];
      edge.points = end === 'from' ? routed : routed.reverse();
    }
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

function externalCaptionEntrance(node: PlacedNode, first: Point, next: Point, horizontal: boolean,
  body: { width: number; height: number } | undefined, approach: Point): Point[] {
  const center = node.x + node.width / 2;
  if (!horizontal && approach.y < first.y) {
    const tip = { x: center, y: node.y + (body ? 0 : headY - headRadius) };
    return [tip, { x: tip.x, y: next.y }];
  }
  const side = horizontal ? Math.sign(approach.x - first.x) : approach.x >= center ? 1 : -1;
  const tip = { x: center + side * (body ? body.width / 2 : armReach), y: node.y + (body ? body.height / 2 : armY) };
  if (horizontal) return [tip, { x: next.x, y: tip.y }];
  // A route from below goes around the measured exterior caption.
  const clearX = side > 0 ? node.x + node.width + 10 : node.x - 10;
  return [tip, { x: clearX, y: tip.y }, { x: clearX, y: next.y }];
}
