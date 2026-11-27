import type { DiagramNode } from '../model.js';
import type { Canvas, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';

export const workflowShapes = new Set<DiagramNode['kind']>(['process', 'terminator', 'decision', 'input-output']);
const slope = 18;

export function measureWorkflow(
  node: DiagramNode, header: PlacedNode['header'], text: TextMetrics,
): Pick<PlacedNode, 'node' | 'header' | 'width' | 'height' | 'headerHeight' | 'compartments'> {
  const lines = header.map(row => row.text);
  const labelWidth = Math.max(...lines.map(line => text.measure(line)), 0);
  const labelHeight = lines.length * LINE_HEIGHT;
  let width = Math.max(144, labelWidth + 40);
  let height = labelHeight + 24;
  if (node.kind === 'decision') {
    width = labelWidth ? Math.max(144, labelWidth * 1.4 + 40) : 46;
    height = labelWidth ? Math.max(94, labelHeight * 1.5 + 32) : 46;
  }
  if (node.kind === 'input-output') width += slope * 2;
  return { node, header, width, height, headerHeight: height, compartments: [] };
}

function corners({ node, x, y, width, height }: PlacedNode): Point[] {
  const right = x + width;
  const bottom = y + height;
  if (node.kind === 'decision') {
    return [{ x: x + width / 2, y }, { x: right, y: y + height / 2 },
      { x: x + width / 2, y: bottom }, { x, y: y + height / 2 }];
  }
  return [{ x: x + slope, y }, { x: right, y }, { x: right - slope, y: bottom }, { x, y: bottom }];
}

function cornerRadius(node: PlacedNode): number {
  return Math.min(30, node.width / 2, node.height / 2);
}

export function drawWorkflow(canvas: Canvas, node: PlacedNode): void {
  const { id, kind } = node.node;
  const { x, y, width, height } = node;
  canvas.group(`data-node="${escapeXml(id)}" data-kind="${kind}" data-workflow-shape="${kind}"`, () => {
    if (kind === 'process') canvas.rectangle(x, y, width, height, id);
    else if (kind === 'terminator') canvas.roundedRectangle(x, y, width, height, cornerRadius(node), id);
    else canvas.outline(corners(node), id);
    const top = y + (height - node.header.length * LINE_HEIGHT) / 2;
    node.header.forEach(({ text }, index) => canvas.text(text, x + width / 2, top + index * LINE_HEIGHT));
  });
}

export function fitWorkflowEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const shapes = new Map(nodes.filter(({ node }) => workflowShapes.has(node.kind) && node.kind !== 'process').map(node => [node.node.id, node]));
  if (!shapes.size) return;
  for (const { edge, points } of edges) for (const end of ['from', 'to'] as const) {
    const node = shapes.get(edge[end]);
    if (!node || points.length < 2) continue;
    const index = end === 'from' ? 0 : points.length - 1;
    const point = points[index]!;
    const next = points[index + (end === 'from' ? 1 : -1)]!;
    const horizontal = Math.abs(next.x - point.x) >= Math.abs(next.y - point.y);
    // Preserve the perpendicular coordinate on both sides of the edge.
    // In particular, an offset branch into a diamond meets its sloping face.
    points[index] = node.node.kind === 'terminator'
      ? roundedReception(node, point, horizontal)
      : polygonReception(corners(node), point, next, horizontal);
  }
}

function polygonReception(vertices: Point[], point: Point, next: Point, horizontal: boolean): Point {
  const axis = horizontal ? 'x' : 'y';
  const cross = horizontal ? 'y' : 'x';
  const intersections: number[] = [];
  for (const [i, a] of vertices.entries()) {
    const b = vertices[(i + 1) % vertices.length]!;
    const fixed = point[cross];
    if (fixed < Math.min(a[cross], b[cross]) || fixed > Math.max(a[cross], b[cross])) continue;
    const span = b[cross] - a[cross];
    if (Math.abs(span) < 0.001) intersections.push(a[axis], b[axis]);
    else intersections.push(a[axis] + (b[axis] - a[axis]) * (fixed - a[cross]) / span);
  }
  if (!intersections.length) return point;
  const reception = next[axis] < point[axis] ? Math.min(...intersections) : Math.max(...intersections);
  return { ...point, [axis]: reception };
}

function roundedReception(node: PlacedNode, point: Point, horizontal: boolean): Point {
  const radius = cornerRadius(node);
  const axis = horizontal ? 'x' : 'y';
  const cross = horizontal ? 'y' : 'x';
  const length = horizontal ? node.width : node.height;
  const breadth = horizontal ? node.height : node.width;
  const innerStart = node[cross] + radius;
  const innerEnd = node[cross] + breadth - radius;
  const offset = point[cross] - Math.min(innerEnd, Math.max(innerStart, point[cross]));
  if (!offset) return point;
  const bringIn = radius - Math.sqrt(Math.max(0, radius ** 2 - offset ** 2));
  return { ...point, [axis]: point[axis] + (point[axis] < node[axis] + length / 2 ? bringIn : -bringIn) };
}
