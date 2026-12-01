import type { EdgeStyle, GraphDiagram } from '../model.js';
import { associationTetherView } from '../association-box.js';
import { resolveStyle } from '../styles.js';
import { placeCompactInterfaceGlyphs } from './compact-interfaces.js';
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
  const tethers = layout.associationClassLinks.map(link => {
    const edge = diagram.edges[link.edgeIndex]!;
    const style: EdgeStyle | undefined = resolveStyle(diagram, { target: 'association-attachment', id: edge.id,
      kind: edge.kind, stereotype: edge.styleClasses, stereotypeOrder: edge.styleClasses, styleClasses: edge.styleClasses }, edge.associationAttachment?.style);
    if (style) link.style = style;
    return { link, view: associationTetherView(edge) };
  });
  const otherCaptions = [...layout.edges.flatMap(edge => edge.labels), ...layout.qualifiers ?? [],
    ...(layout.interfaceGlyphs ?? []).map(glyph => glyph.bounds)];
  const stems = tethers.flatMap(({ link, view }) => view?.interfaces && !link.style?.hidden
    ? [{ edge: view, points: link.points, labels: [], link }] : []);
  // UML 2.5.1 §§10.4.4 and 11.2.4. Reserve space for balls and sockets
  // on the annotation itself before its text searches for a clear box.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const glyphs = placeCompactInterfaceGlyphs(layout.nodes, stems, otherCaptions);
  for (const glyph of glyphs) {
    const link = stems[glyph.edgeIndex]!.link;
    (link.interfaceGlyphs ??= []).push({ ...glyph, edgeIndex: link.edgeIndex });
    layout.width = Math.max(layout.width, Math.ceil(glyph.bounds.x + glyph.bounds.width + 16));
    layout.height = Math.max(layout.height, Math.ceil(glyph.bounds.y + glyph.bounds.height + 16));
  }
  const occupied = [
    ...layout.nodes.map(node => ({ x: node.x, y: node.y, width: node.width,
      height: node.hasChildren ? node.headerHeight : node.height })),
    ...otherCaptions, ...glyphs.map(glyph => glyph.bounds),
    ...layout.edges.flatMap(edge => edge.points.slice(1).map((to, index) => {
      const from = edge.points[index]!;
      return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
    })),
  ].map(box => expanded(box, 4));
  for (const { link, view } of tethers) {
    if (!view?.label || link.points.length < 2) continue;
    const caption = measureRelationshipName(view, text, text.terminal ? undefined : link.style?.text,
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
