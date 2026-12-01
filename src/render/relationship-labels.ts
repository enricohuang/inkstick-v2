import type { BackgroundPaint, DiagramEdge, TextFormat, TextStyle, VisibilityIcons } from '../model.js';
import { defaultPageBackground, type DrawingSurface, type Point } from './canvas.js';
import { inlineLabelPadding } from './edge-label-nodes.js';
import { edgeLabel } from './edges.js';
import type { PlacedEdge, PlacedEdgeLabel } from './graph.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import { resolveTextColor } from './text-color.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { relationshipGlyph, visibilityCaption } from './relationship-visibility.js';
import { drawVisibilityGlyph, type VisibilityGlyph } from './visibility-glyph.js';

const readingSpace = 20;
const fontSize = 15;
export interface RelationshipGlyphRow {
  text: string;
  height: number;
  leadingWidth: number;
  glyph?: VisibilityGlyph;
}
export type RelationshipNameMetrics = Pick<PlacedEdgeLabel, 'lines' | 'width' | 'height' | 'styledRows' | 'rows' | 'readingColor'>;

/** Reserve the reading symbol in every layout that measures the center
 * caption. The direction is independent of marker paint at route ends. */
export function measureRelationshipName(
  edge: DiagramEdge, text: TextMetrics, style: TextStyle | undefined,
  { wrapWidth, padding, omitEmptyRows, visibilityIcons, textFormat }:
    { wrapWidth: number; padding: number; omitEmptyRows: boolean; visibilityIcons?: VisibilityIcons; textFormat?: TextFormat },
): RelationshipNameMetrics | undefined {
  const presentation = edge.labelPresentation;
  const glyph = presentation && !text.terminal ? relationshipGlyph(presentation, visibilityIcons) : undefined;
  const caption = edgeLabel(presentation && !glyph ? { ...edge, label: visibilityCaption(edge.label, presentation.visibility, textFormat) } : edge);
  const limit = glyph ? Math.min(wrapWidth, 200) : wrapWidth;
  const styled = caption && style ? measureStyledCaption(caption, limit, text, { size: fontSize, ...style }, {}) : undefined;
  const styledRows = omitEmptyRows ? styled?.filter(row => Boolean(row.text)) : styled;
  const measured = styledRows?.map(row => row.text) ?? (caption ? wrapMeasured(caption, limit, text, fontSize) : []);
  const lines = omitEmptyRows ? measured.filter(Boolean) : measured;
  if (!lines.length && edge.labelDirection === undefined && !glyph) return;
  if (!lines.length) lines.push('');
  const measuredBox = styledRows?.length ? styledCaptionExtent(styledRows)
    : { width: Math.max(...lines.map(line => text.measure(line, fontSize))), height: lines.length * LINE_HEIGHT };
  const inset = edge.labelPlacement === 'node' ? inlineLabelPadding(edge) : 0;
  const leadingWidth = glyph ? glyph.envelope + 6 : 0;
  const rows = glyph ? lines.map((value, index) => ({ text: value, leadingWidth,
    height: Math.max(styledRows?.[index]?.height ?? LINE_HEIGHT, index === 0 ? glyph.envelope : 0),
    ...(index === 0 && { glyph }),
  })) : undefined;
  const height = rows?.reduce((total, row) => total + row.height, 0) ?? measuredBox.height;
  return {
    lines, width: measuredBox.width + padding + 2 * inset + leadingWidth + (edge.labelDirection ? readingSpace : 0),
    height: height + 2 * inset,
    ...(rows && { rows }),
    ...(styledRows?.length && { styledRows }),
    ...(edge.labelDirection && style?.color !== undefined && { readingColor: style.color }),
  };
}

/** PlantUML Class “Label on relations” draws a name-reading triangle.
 * Follow the actual route run nearest the caption, in semantic source
 * to target order. This keeps reversed, orthogonal and loop routes usable.
 * https://plantuml.com/class-diagram#4a705b44651caa59 */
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
  const at = { x: label.x + label.width - readingSpace / 2, y: label.y + (label.rows?.[0]?.height ?? label.styledRows?.[0]?.height ?? LINE_HEIGHT) / 2 };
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
    for (const [index, row] of label.styledRows.entries()) {
      const height = label.rows?.[index]?.height ?? row.height ?? LINE_HEIGHT;
      drawStyledCaption(surface, row, label.x + 4, label.x + width - 4,
        top + (height - (row.height ?? LINE_HEIGHT)) / 2, 'center', background);
      top += height;
    }
  } else {
    const center = label.x + width / 2;
    let top = label.y;
    label.lines.forEach((line, index) => {
      const rowHeight = label.rows?.[index]?.height ?? LINE_HEIGHT;
      surface.text(line, center, top + (rowHeight - LINE_HEIGHT) / 2, fontSize);
      top += rowHeight;
    });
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
  const first = body.rows?.[0];
  const leadingWidth = first?.leadingWidth ?? 0;
  if (first?.glyph) drawVisibilityGlyph(surface, first.glyph, body.x + 4, body.y + first.height / 2, key);
  const rows = leadingWidth ? { ...body, x: body.x + leadingWidth } : body;
  drawRelationshipRows(surface, rows, body.width - leadingWidth - (direction ? readingSpace : 0), background);
  if (direction) {
    // PlantUML Class “Label on relations”. The triangle reads as part of
    // its caption and uses the same ink; the arrowhead is an end marker.
    // https://plantuml.com/class-diagram#4a705b44651caa59
    const ink = label.readingColor === undefined ? undefined : resolveTextColor(label.readingColor, background ?? page);
    surface.group(`data-label-direction="${direction}"`,
      () => surface.outline(readingTriangle(placed, body), key + ':reading-direction', true, ink ? { color: ink, background: ink } : undefined));
  }
}
