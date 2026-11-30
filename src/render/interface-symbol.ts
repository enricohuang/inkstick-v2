import type { DiagramNode, PageBorder } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

export type InterfaceSymbol = 'provided' | 'required';
const radius = 12;
export const descriptionCircleRadius = 16;
const centerOffset = 18;
const labelOffset = centerOffset + radius + 7;
const clearance = 12;

export function interfaceSymbol(node: DiagramNode): InterfaceSymbol | undefined {
  if (isDescriptionCircle(node)) return;
  if (node.kind === 'required-interface') return 'required';
  if (node.kind === 'provided-interface' || node.interfaceNotation === 'circle') return 'provided';
}

function isDescriptionCircle(node: DiagramNode): boolean {
  return node.descriptionShape === 'circle' || node.descriptionShape === 'interface' ||
    node.descriptionShape === 'boundary' || node.descriptionShape === 'control' || node.descriptionShape === 'entity';
}

export function measureInterfaceSymbol(node: DiagramNode, caption: string, text: TextMetrics, labels: readonly string[] = []) {
  const header = [...labels, caption].flatMap(value => wrapMeasured(value, 250, text))
    .map(value => ({ text: value, underline: false }));
  const height = labelOffset + header.length * LINE_HEIGHT + 5;
  return {
    node, header, width: Math.max(78, ...header.map(line => text.measure(line.text) + 20)),
    height, headerHeight: height, compartments: [],
  };
}

/** The measured lower caption footprint sets the clearance above the
 * glyph. Move its painted center, caption and connector contacts together.
 * UML 2.5.1 §10.4.4 defines the ball/socket roles. PlantUML issue 1460
 * documents the presentation switch around circle captions.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://github.com/plantuml/plantuml/issues/1460 */
export function balanceInterfaceCaption<T extends {
  node: DiagramNode; header: readonly unknown[]; height: number; headerHeight: number; descriptionTop?: number;
}>(metrics: T): T & { interfaceLabelTop?: number } {
  const { node, header, descriptionTop } = metrics;
  if (node.container || !header.length) return metrics;
  const description = node.descriptionShape === 'interface' || node.descriptionShape === 'circle';
  if (!description && !interfaceSymbol(node)) return metrics;
  const center = description ? descriptionCircleRadius : centerOffset;
  const inset = Math.max(0, metrics.height - 2 * center);
  if (!inset) return metrics;
  return { ...metrics, height: metrics.height + inset, headerHeight: metrics.headerHeight + inset, interfaceLabelTop: inset,
    ...(descriptionTop !== undefined && { descriptionTop: descriptionTop + inset }) };
}

export function descriptionCircleCenter(node: PlacedNode): Point {
  // Boundary reserves space for its left stem. The route and the
  // visible ball share the same center, offset from the caption.
  const shift = node.node.descriptionShape === 'boundary' ? 10 : 0;
  return { x: node.x + node.width / 2 + shift, y: node.y + descriptionCircleRadius + (node.interfaceLabelTop ?? 0) };
}

function centerOf(node: PlacedNode): Point {
  return isDescriptionCircle(node.node) ? descriptionCircleCenter(node)
    : { x: node.x + node.width / 2, y: node.y + centerOffset + (node.interfaceLabelTop ?? 0) };
}

function fromCenter(center: Point, axis: Point, distance: number): Point {
  return { x: center.x + axis.x * distance, y: center.y + axis.y * distance };
}

/** UML 2.5.1 §10.4.4. The opening faces away from the socket's stem. */
export function drawSocket(
  canvas: DrawingSurface, center: Point, opening: Point, radius: number, key: string,
  paint?: Pick<PageBorder, 'color' | 'roughness'>,
): void {
  const dx = -opening.y * radius;
  const dy = opening.x * radius;
  canvas.arc({ x: center.x + dx, y: center.y + dy }, { x: center.x - dx, y: center.y - dy }, radius, key, paint);
}

export function drawInterfaceSymbol(canvas: DrawingSurface, node: PlacedNode, symbol: InterfaceSymbol): void {
  const center = centerOf(node);
  const key = node.node.id;
  const opening = node.interfaceOpening ?? { x: 1, y: 0 };
  canvas.group(`data-node="${escapeXml(key)}" data-kind="${node.node.kind}" data-interface-symbol="${symbol}"`, () => {
    if (symbol === 'provided') canvas.ellipse(center, radius * 2, radius * 2, `${key}:ball`);
    else drawSocket(canvas, center, opening, radius, `${key}:socket`);
    node.header.forEach(({ text }, index) => canvas.text(text, center.x, center.y + (labelOffset - centerOffset) + index * LINE_HEIGHT));
  }, node.node.link, node);
}

export function fitInterfaceEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const symbols = new Map(nodes.filter(node => interfaceSymbol(node.node) || isDescriptionCircle(node.node)).map(node => [node.node.id, node]));
  if (!symbols.size) return;
  for (const { edge } of edges) {
    if (edge.kind !== 'assembly') continue;
    const source = symbols.get(edge.from);
    const target = symbols.get(edge.to);
    if (!source || !target) continue;
    const provider = source.node.kind === 'required-interface' ? target : source;
    const socket = provider === source ? target : source;
    if (socket.node.kind !== 'required-interface' ||
        interfaceSymbol(provider.node) !== 'provided' && !isDescriptionCircle(provider.node)) continue;
    // In an explicit assembly the named socket opens toward the named ball.
    const dx = centerOf(provider).x - centerOf(socket).x;
    const dy = centerOf(provider).y - centerOf(socket).y;
    socket.interfaceOpening ??= Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) };
  }
  for (const edge of edges) for (const end of ['from', 'to'] as const) {
    const node = symbols.get(edge.edge[end]);
    if (!node) continue;
    const points = end === 'from' ? edge.points : [...edge.points].reverse();
    const start = points[0]!;
    const nextIndex = points.findIndex(point => point.x !== start.x || point.y !== start.y);
    if (nextIndex < 0) continue;
    const next = points[nextIndex]!;
    const center = centerOf(node);
    const horizontal = Math.abs(next.x - start.x) >= Math.abs(next.y - start.y);
    let side = horizontal ? { x: Math.sign(next.x - start.x), y: 0 } : { x: 0, y: Math.sign(next.y - start.y) };
    // The layout box includes the caption. Approach around that area from the
    // sides whenever a route enters below it, then attach to the visible ink.
    const below = side.y > 0;
    if (below) {
      // The Boundary stem makes the ball asymmetric. Choose the escape
      // side using the caption's center so a straight down link has a
      // stable side even though its reception is shifted to the right.
      const boundary = node.node.descriptionShape === 'boundary';
      const split = boundary ? node.x + node.width / 2 - 1e-6 : center.x;
      side = { x: next.x >= split ? 1 : -1, y: 0 };
    }
    if (node.node.kind === 'required-interface') {
      node.interfaceOpening ??= { x: 0 - side.x, y: 0 - side.y };
      const opening = node.interfaceOpening;
      if (side.x === opening.x && side.y === opening.y) {
        side = side.x ? { x: 0, y: -1 } : { x: next.x >= center.x ? 1 : -1, y: 0 };
      }
    }
    const tip = fromCenter(center, side, isDescriptionCircle(node.node) ? descriptionCircleRadius : radius);
    const detourX = side.x < 0 ? node.x - clearance : node.x + node.width + clearance;
    const elbow = side.x ? { x: next.x, y: tip.y } : { x: tip.x, y: next.y };
    const entrance = below && side.x ? [tip, { x: detourX, y: tip.y }, { x: detourX, y: next.y }] : [tip, elbow];
    const route = [...entrance, ...points.slice(nextIndex)].filter((point, index, all) => {
      const previous = all[index - 1];
      return !previous || point.x !== previous.x || point.y !== previous.y;
    });
    edge.points = end === 'from' ? route : route.reverse();
  }
}
