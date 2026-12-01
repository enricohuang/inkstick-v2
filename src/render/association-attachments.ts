import type { EdgeStyle, GraphDiagram } from '../model.js';
import { resolveStyle } from '../styles.js';
import type { GraphLayout } from './graph.js';
import { routeIndependentLabel } from './measured-edge-routes.js';
import { expanded, overlaps } from './orthogonal-routing.js';
import { measureRelationshipName } from './relationship-labels.js';
import type { TextMetrics } from './text.js';

/** Measure after the router and aspect adjustment have finished moving
 * the tether. Take its face from the same backend that draws it. Keep the
 * primary relationship and the other captions available as obstacles.
 * PlantUML Class, “Association classes” and “Label on relations”.
 * https://plantuml.com/class-diagram */
export function placeAssociationAttachments(diagram: GraphDiagram, layout: GraphLayout, text: TextMetrics): void {
  if (!layout.associationClassLinks?.length) return;
  const occupied = [
    ...layout.nodes.map(node => ({ x: node.x, y: node.y, width: node.width,
      height: node.hasChildren ? node.headerHeight : node.height })),
    ...layout.edges.flatMap(edge => edge.labels), ...layout.qualifiers ?? [],
    ...layout.edges.flatMap(edge => edge.points.slice(1).map((to, index) => {
      const from = edge.points[index]!;
      return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
    })),
    ...(layout.interfaceGlyphs ?? []).map(glyph => glyph.bounds),
  ].map(box => expanded(box, 4));
  for (const link of layout.associationClassLinks) {
    const edge = diagram.edges[link.edgeIndex]!;
    const attachment = edge.associationAttachment;
    const style: EdgeStyle | undefined = resolveStyle(diagram, { target: 'association-attachment', id: edge.id,
      kind: edge.kind, stereotype: edge.styleClasses, stereotypeOrder: edge.styleClasses, styleClasses: edge.styleClasses }, attachment?.style);
    if (style) link.style = style;
    if (!attachment?.label || link.points.length < 2) continue;
    const caption = measureRelationshipName({ from: edge.from, to: attachment.node, kind: 'annotation', label: attachment.label },
      text, text.terminal ? undefined : style?.text,
      { wrapWidth: 190, padding: 12, omitEmptyRows: true, textFormat: diagram.textFormat });
    const [label] = routeIndependentLabel(link.points, caption, occupied);
    if (!label) continue;
    if (occupied.some(box => overlaps(box, label))) {
      const anchor = label.y;
      for (const offset of [12, 24, 48, 96]) {
        label.y = anchor + offset;
        if (occupied.every(box => !overlaps(box, label))) break;
      }
      if (occupied.some(box => overlaps(box, label))) {
        label.x = layout.width + 12;
        label.y = anchor;
      }
    }
    occupied.push(expanded(label, 4));
    layout.width = Math.max(layout.width, Math.ceil(label.x + label.width + 16));
    layout.height = Math.max(layout.height, Math.ceil(label.y + label.height + 16));
    link.label = label;
  }
}
