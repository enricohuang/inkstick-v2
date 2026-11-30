import type { BackgroundPaint, DiagramEdge, TextStyle } from '../model.js';
import { defaultPageBackground, type DrawingSurface, type Point } from './canvas.js';
import { inlineLabelPadding } from './edge-label-nodes.js';
import { edgeLabel } from './edges.js';
import type { PlacedEdge, PlacedEdgeLabel } from './graph.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import { resolveTextColor } from './text-color.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

const readingSpace = 20;
const fontSize = 15;
export type RelationshipNameMetrics = Pick<PlacedEdgeLabel, 'lines' | 'width' | 'height' | 'styledRows' | 'readingColor'>;

/** Reserve the reading symbol in every layout that measures the center
 * caption. The direction is independent of marker paint at route ends. */
export function measureRelationshipName(
  edge: DiagramEdge, text: TextMetrics, style: TextStyle | undefined,
  { wrapWidth, padding, omitEmptyRows }: { wrapWidth: number; padding: number; omitEmptyRows: boolean },
): RelationshipNameMetrics | undefined {
  const caption = edgeLabel(edge);
  const styled = caption && style ? measureStyledCaption(caption, wrapWidth, text, { size: fontSize, ...style }, {}) : undefined;
  const styledRows = omitEmptyRows ? styled?.filter(row => Boolean(row.text)) : styled;
  const measured = styledRows?.map(row => row.text) ?? (caption ? wrapMeasured(caption, wrapWidth, text, fontSize) : []);
  const lines = omitEmptyRows ? measured.filter(Boolean) : measured;
  if (!lines.length && edge.labelDirection === undefined) return;
  if (!lines.length) lines.push('');
  const measuredBox = styledRows?.length ? styledCaptionExtent(styledRows)
    : { width: Math.max(...lines.map(line => text.measure(line, fontSize))), height: lines.length * LINE_HEIGHT };
  const inset = edge.labelPlacement === 'node' ? inlineLabelPadding(edge) : 0;
  return {
    lines, width: measuredBox.width + padding + 2 * inset + (edge.labelDirection ? readingSpace : 0),
    height: measuredBox.height + 2 * inset,
    ...(styledRows?.length && { styledRows }),
    ...(edge.labelDirection && style?.color !== undefined && { readingColor: style.color }),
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

export function drawRelationshipRows(
  surface: DrawingSurface, label: PlacedEdgeLabel, width = label.width, background?: BackgroundPaint,
): void {
  if (label.styledRows) {
    let top = label.y;
    for (const row of label.styledRows) {
      drawStyledCaption(surface, row, label.x + 4, label.x + width - 4, top, 'center', background);
      top += row.height ?? LINE_HEIGHT;
    }
  } else {
    const center = label.x + width / 2;
    label.lines.forEach((line, row) => surface.text(line, center, label.y + row * LINE_HEIGHT, fontSize));
  }
}

export function drawRelationshipName(surface: DrawingSurface, placed: PlacedEdge, label: PlacedEdgeLabel, key: string,
  page: BackgroundPaint = defaultPageBackground): void {
  const direction = placed.edge.labelDirection;
  const frame = placed.edge.labelFrameStyle;
  const inset = placed.edge.labelPlacement === 'node' ? inlineLabelPadding(placed.edge) : 0;
  if (label.inlineNode && frame) {
    surface.group(`data-edge-label-frame="${key}"`, () =>
      surface.documentFrame(label.x, label.y, label.width, label.height, key + ':caption', frame));
  }
  const body = inset ? { ...label, x: label.x + inset, y: label.y + inset, width: label.width - 2 * inset } : label;
  const background = label.inlineNode ? (frame?.fill === 'none' ? page : frame?.background ?? page) : undefined;
  drawRelationshipRows(surface, body, body.width - (direction ? readingSpace : 0), background);
  if (direction) {
    // PlantUML Class “Label on relations”. The triangle reads as part of
    // its caption and uses the same ink; the arrowhead is an end marker.
    // https://plantuml.com/class-diagram#label-on-relations
    const ink = label.readingColor === undefined ? undefined : resolveTextColor(label.readingColor, background ?? page);
    surface.group(`data-label-direction="${direction}"`,
      () => surface.outline(readingTriangle(placed, body), key + ':reading-direction', true, ink ? { color: ink, background: ink } : undefined));
  }
}
