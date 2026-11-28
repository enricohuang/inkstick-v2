import type { DiagramEdge, StyleRule } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface, Point } from './canvas.js';
import { edgeLabel } from './edges.js';
import type { PlacedEdge, PlacedEdgeLabel } from './graph.js';
import { matchingGraphTextRules, textFromRules } from './graph-text-rules.js';
import { drawStyledCaption, measureStyledCaption } from './styled-caption.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

const readingSpace = 20;
const fontSize = 15;
export type RelationshipNameMetrics = Pick<PlacedEdgeLabel, 'lines' | 'width' | 'height' | 'styledRows'>;

/** Reserve the reading symbol in every layout that measures the center
 * caption. The direction is independent of marker paint at route ends. */
export function measureRelationshipName(
  edge: DiagramEdge, text: TextMetrics, rules: readonly StyleRule[],
  { wrapWidth, padding, omitEmptyRows }: { wrapWidth: number; padding: number; omitEmptyRows: boolean },
): RelationshipNameMetrics | undefined {
  const caption = edgeLabel(edge);
  const matching = matchingGraphTextRules(rules, { id: edge.id }, { kind: edge.kind });
  const textStyle = withTextAppearance(textFromRules(matching, ['element', 'edge']), edge.style?.text ?? {});
  const typography = !text.terminal && Object.keys(textStyle).length ? { size: fontSize, ...textStyle } : undefined;
  const styled = caption && typography ? measureStyledCaption(caption, wrapWidth, text, typography, {}) : undefined;
  const styledRows = omitEmptyRows ? styled?.filter(row => Boolean(row.text)) : styled;
  const measured = styledRows?.map(row => row.text) ?? (caption ? wrapMeasured(caption, wrapWidth, text, fontSize) : []);
  const lines = omitEmptyRows ? measured.filter(Boolean) : measured;
  if (!lines.length && edge.labelDirection === undefined) return;
  if (!lines.length) lines.push('');
  const widths = styledRows?.length ? styledRows.map(row => row.width ?? 0) : lines.map(line => text.measure(line, fontSize));
  const heights = styledRows?.length ? styledRows.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0) : lines.length * LINE_HEIGHT;
  return {
    lines, width: Math.max(...widths) + padding + (edge.labelDirection ? readingSpace : 0), height: heights,
    ...(styledRows?.length && { styledRows }),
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
  const at = { x: label.x + label.width - readingSpace / 2, y: label.y + (label.styledRows?.[0]?.height ?? LINE_HEIGHT) / 2 };
  return [
    { x: at.x + along.x * 6, y: at.y + along.y * 6 },
    { x: at.x - along.x * 4 + across.x * 5, y: at.y - along.y * 4 + across.y * 5 },
    { x: at.x - along.x * 4 - across.x * 5, y: at.y - along.y * 4 - across.y * 5 },
  ];
}

export function drawRelationshipName(surface: DrawingSurface, placed: PlacedEdge, label: PlacedEdgeLabel, key: string): void {
  const direction = placed.edge.labelDirection;
  const width = label.width - (direction ? readingSpace : 0);
  if (label.styledRows) {
    let top = label.y;
    for (const row of label.styledRows) {
      drawStyledCaption(surface, row, label.x + 4, label.x + width - 4, top, 'center');
      top += row.height ?? LINE_HEIGHT;
    }
  } else {
    const center = label.x + width / 2;
    label.lines.forEach((line, row) => surface.text(line, center, label.y + row * LINE_HEIGHT, fontSize));
  }
  if (direction) surface.group(`data-label-direction="${direction}"`,
    () => surface.outline(readingTriangle(placed, label), key + ':reading-direction', true));
}
