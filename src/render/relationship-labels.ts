import type { DiagramEdge } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import { edgeLabel } from './edges.js';
import type { PlacedEdge, PlacedEdgeLabel } from './graph.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

const readingSpace = 20;

/** Reserve the reading symbol in every layout that measures the center
 * caption. The direction is independent of marker paint at route ends. */
export function measureRelationshipName(
  edge: DiagramEdge, text: TextMetrics, wrapWidth = 220, padding = 12, omitEmptyRows = false,
): Pick<PlacedEdgeLabel, 'lines' | 'width' | 'height'> | undefined {
  const caption = edgeLabel(edge);
  const measured = caption ? wrapMeasured(caption, wrapWidth, text, 15) : [];
  const lines = omitEmptyRows ? measured.filter(Boolean) : measured;
  if (!lines.length && edge.labelDirection === undefined) return;
  if (!lines.length) lines.push('');
  return {
    lines, width: Math.max(...lines.map(line => text.measure(line, 15))) + padding + (edge.labelDirection ? readingSpace : 0),
    height: lines.length * LINE_HEIGHT,
  };
}

/** PlantUML Class “Label on relations” draws a name-reading triangle.
 * Follow the actual route run nearest the caption, in semantic source
 * to target order. This keeps reversed, orthogonal and loop routes usable.
 * https://plantuml.com/class-diagram#label-on-relations */
function readingTriangle(placed: PlacedEdge, label: PlacedEdgeLabel): Point[] {
  const centerOfLabel = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
  let closest = Infinity;
  let tangent: Point = { x: 1, y: 0 };
  for (let index = 1; index < placed.points.length; index++) {
    const start = placed.points[index - 1]!, end = placed.points[index]!;
    const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
    if (!length) continue;
    const t = Math.max(0, Math.min(1, ((centerOfLabel.x - start.x) * dx + (centerOfLabel.y - start.y) * dy) / (length * length)));
    const distance = Math.hypot(centerOfLabel.x - start.x - dx * t, centerOfLabel.y - start.y - dy * t);
    if (distance >= closest) continue;
    closest = distance;
    tangent = { x: dx / length, y: dy / length };
  }
  const sign = placed.edge.labelDirection === 'source' ? -1 : 1;
  const along = { x: tangent.x * sign, y: tangent.y * sign };
  const across = { x: -along.y, y: along.x };
  const at = { x: label.x + label.width - readingSpace / 2, y: label.y + LINE_HEIGHT / 2 };
  return [
    { x: at.x + along.x * 6, y: at.y + along.y * 6 },
    { x: at.x - along.x * 4 + across.x * 5, y: at.y - along.y * 4 + across.y * 5 },
    { x: at.x - along.x * 4 - across.x * 5, y: at.y - along.y * 4 - across.y * 5 },
  ];
}

export function drawRelationshipName(surface: DrawingSurface, placed: PlacedEdge, label: PlacedEdgeLabel, key: string): void {
  const direction = placed.edge.labelDirection;
  const center = label.x + (label.width - (direction ? readingSpace : 0)) / 2;
  label.lines.forEach((line, row) => surface.text(line, center, label.y + row * LINE_HEIGHT, 15));
  if (direction) surface.group(`data-label-direction="${direction}"`,
    () => surface.outline(readingTriangle(placed, label), key + ':reading-direction', true));
}
