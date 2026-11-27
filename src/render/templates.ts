import type { DiagramNode, GraphDiagram } from '../model.js';
import type { Canvas, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

export interface TemplateMetrics {
  lines: string[];
  width: number;
  height: number;
}

const signatureFontSize = 15;
export const templateOverhang = 20;

export function templateCaption(node: DiagramNode): string {
  return node.templateCaption ?? node.templateParameters?.join(', ') ?? '';
}

export function measureTemplate(
  node: DiagramNode, display: GraphDiagram['templateDisplay'], text: TextMetrics,
): TemplateMetrics | undefined {
  if (!node.templateParameters || display === 'inline') return;
  const lines = wrapMeasured(templateCaption(node).trim(), 280, text, signatureFontSize);
  return {
    lines,
    width: Math.max(40, ...lines.map(line => text.measure(line, signatureFontSize) + 24)),
    height: lines.length * LINE_HEIGHT + 16,
  };
}

// UML 2.5.1 §7.3.4 superimposes a dashed signature box on the upper
// right of the classifier. ELK sees their combined footprint. Edges and
// ports still meet the visible classifier body.
export function classifierBody(node: PlacedNode) {
  const top = (node.template?.height ?? 0) / 2;
  return {
    y: node.y + top,
    width: node.width - (node.template ? templateOverhang : 0),
    height: node.height - top,
  };
}

const clamp = (value: number, lower: number, upper: number) => Math.max(lower, Math.min(value, upper));

function fitTip(node: PlacedNode, point: Point, next: Point): Point {
  const body = classifierBody(node);
  const signature = node.template!;
  const signatureLeft = node.x + node.width - signature.width;
  if (Math.abs(point.y - next.y) < 0.01) {
    const right = point.x > node.x + node.width / 2;
    return {
      x: node.x + (right ? body.width : 0),
      y: clamp(point.y, right ? node.y + signature.height + 12 : body.y + 8, node.y + node.height - 8),
    };
  }
  const bottom = point.y > node.y + node.height / 2;
  return {
    x: clamp(point.x, node.x + 8, bottom ? node.x + body.width - 8 : signatureLeft - 12),
    y: bottom ? node.y + node.height : body.y,
  };
}

// Insert the jog within the first run to preserve both the middle of the
// route and the marker's original axis, even for an edge with just two points.
function moveEnd(points: Point[], end: 'from' | 'to', tip: Point): void {
  const route = end === 'from' ? [...points] : [...points].reverse();
  const [old, next] = route as [Point, Point, ...Point[]];
  if (old.x === tip.x && old.y === tip.y) return;
  const horizontal = Math.abs(old.y - next.y) < 0.01;
  const middle = (horizontal ? old.x + next.x : old.y + next.y) / 2;
  const first = horizontal ? { x: middle, y: tip.y } : { x: tip.x, y: middle };
  const second = horizontal ? { x: middle, y: next.y } : { x: next.x, y: middle };
  const sameAxis = horizontal ? tip.y === next.y : tip.x === next.x;
  const elbows = sameAxis ? [] : [first, second];
  const revised = [tip, ...elbows, ...route.slice(1)];
  points.splice(0, points.length, ...(end === 'from' ? revised : revised.reverse()));
}

export function fitTemplateEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const templates = new Map(nodes.filter(node => node.template).map(node => [node.node.id, node]));
  for (const node of templates.values()) {
    const body = classifierBody(node);
    for (const port of node.ports) {
      const center = { x: port.x + port.width / 2, y: port.y + port.height / 2 };
      const outward = {
        north: { x: center.x, y: center.y - 1 }, south: { x: center.x, y: center.y + 1 },
        east: { x: center.x + 1, y: center.y }, west: { x: center.x - 1, y: center.y },
      }[port.side];
      const visible = fitTip(node, center, outward);
      const dx = (port.side === 'west' ? node.x : port.side === 'east' ? node.x + body.width : visible.x) - center.x;
      const dy = visible.y - center.y;
      port.x += dx;
      port.y += dy;
      if (port.caption) {
        port.caption.x += dx;
        port.caption.y += dy;
      }
    }
  }
  for (const edge of edges) {
    if (edge.points.length < 2) continue;
    for (const end of ['from', 'to'] as const) {
      const [owner, portId] = edge.edge[end].split('.');
      const node = templates.get(owner!);
      if (!node) continue;
      fitTemplateEndpoint(node, edge.points, end, portId);
    }
  }
}

export function fitTemplateEndpoint(
  node: PlacedNode, points: Point[], end: 'from' | 'to', portId?: string,
): void {
  if (!node.template || points.length < 2) return;
  const tip = end === 'from' ? points[0]! : points.at(-1)!;
  const adjacent = end === 'from' ? points[1]! : points.at(-2)!;
  const port = portId === undefined ? undefined : node.ports.find(port => port.id === portId);
  const visible = port
    ? { x: port.x + port.width / 2, y: port.y + port.height / 2 }
    : fitTip(node, tip, adjacent);
  moveEnd(points, end, visible);
}

export function drawTemplate(canvas: Canvas, node: PlacedNode): void {
  if (!node.template) return;
  const { width, height, lines } = node.template;
  const left = node.x + node.width - width;
  const id = node.node.id;
  canvas.group(`data-template-owner="${escapeXml(id)}"`, () => {
    canvas.rectangle(left, node.y, width, height, id + ':template', true);
    lines.forEach((line, index) =>
      canvas.text(line, left + 12, node.y + 8 + index * LINE_HEIGHT, signatureFontSize, 'left'));
  });
}
