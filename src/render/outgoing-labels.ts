import type { DiagramNode, Direction, GraphDiagram, TextStyle } from '../model.js';
import { resolveStyle } from '../styles.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import type { Point } from './canvas.js';
import { expanded, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { measureStyledCaption, styledCaptionExtent, type StyledCaptionRow } from './styled-caption.js';
import type { TextMetrics } from './text.js';

export interface WorkflowAnnotation extends Rectangle {
  node: string;
  role: 'outgoing-label';
  lines: string[];
  styledRows: StyledCaptionRow[];
}

export interface OutgoingFootprint {
  body: Rectangle;
  caption: Omit<WorkflowAnnotation, 'node'>;
}

export function outgoingLabelStyle(diagram: GraphDiagram, node: DiagramNode): TextStyle | undefined {
  if (!node.outgoingLabel) return;
  return resolveStyle(diagram, { target: 'edge', kind: 'control-flow', labelPlacement: 'adjacent' },
    node.outgoingLabelStyle && { text: node.outgoingLabelStyle })?.text;
}

/** Reserve the unconnected continuation cue together with the decision.
 * UML 2.5.1 §15.3.3.6 keeps semantic choices on its real outgoing edges.
 * PlantUML Activity, “While loop”, displays an explicit exit cue even
 * when the author ends the drawing at the loop boundary.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/activity-diagram-beta#while-loop */
export function reserveOutgoingLabel<T extends Pick<PlacedNode, 'node' | 'width' | 'height'>>(
  measured: T, diagram: GraphDiagram, direction: Direction, text: TextMetrics,
): T & { outgoingFootprint?: OutgoingFootprint } {
  const { node, width, height } = measured;
  if (!node.outgoingLabel) return measured;
  const style = outgoingLabelStyle(diagram, node);
  const styledRows = measureStyledCaption(node.outgoingLabel, 240, text, { size: 14, ...style }, {}, false);
  const extent = styledCaptionExtent(styledRows);
  const captionWidth = extent.width + 12;
  const captionHeight = extent.height;
  const gap = 14;
  const x = direction === 'left' ? -captionWidth - gap : direction === 'right' ? width + gap : (width - captionWidth) / 2;
  const y = direction === 'up' ? -captionHeight - gap : direction === 'down' ? height + gap : (height - captionHeight) / 2;
  const left = Math.min(x, 0), top = Math.min(y, 0);
  return {
    ...measured,
    width: Math.max(width, x + captionWidth) - left,
    height: Math.max(height, y + captionHeight) - top,
    outgoingFootprint: {
      body: { x: -left, y: -top, width, height },
      caption: {
        x: x - left, y: y - top, width: captionWidth, height: captionHeight,
        role: 'outgoing-label', lines: styledRows.map(row => row.text), styledRows,
      },
    },
  };
}

export function placeOutgoingLabels(nodes: GraphLayout['nodes'], edges: GraphLayout['edges']): WorkflowAnnotation[] {
  const positioned = new Map<string, { node: PlacedNode; caption: WorkflowAnnotation }>();
  for (const node of nodes) {
    const footprint = node.outgoingFootprint;
    if (!footprint) continue;
    const { body, caption } = footprint;
    const annotation = { ...caption, node: node.node.id, x: node.x + caption.x, y: node.y + caption.y };
    positioned.set(node.node.id, { node, caption: annotation });
    Object.assign(node, body, { x: node.x + body.x, y: node.y + body.y });
    delete node.outgoingFootprint;
  }
  if (!positioned.size) return [];

  const captions = [...positioned.values()].map(({ caption }) => caption);
  const clearance = captions.map(caption => expanded(caption, 4));
  const inside = (point: Point, box: Rectangle) => point.x >= box.x - 1e-6 && point.y >= box.y - 1e-6 &&
    point.x <= box.x + box.width + 1e-6 && point.y <= box.y + box.height + 1e-6;

  // A provider can attach on the far edge of the reserved unit. Rejoin
  // the route beyond the caption's footprint, then let polygon reception
  // trim the local path against the decision glyph.
  for (const placed of edges) {
    if (placed.points.length < 2) continue;
    const { from, to } = placed.edge;
    const reconnect = (owner: string, reversed: boolean) => {
      const position = positioned.get(owner);
      if (!position) return;
      const points = reversed ? placed.points.slice().reverse() : placed.points;
      const { node } = position;
      if (inside(points[0]!, node)) return;
      const joinIndex = points.findIndex((point, index) => index > 0 && !clearance.some(box => inside(point, box)));
      if (joinIndex < 0) return;
      const join = points[joinIndex]!;
      const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
      const faces = [
        { axis: 'x' as const, coordinate: node.x, step: -1 },
        { axis: 'x' as const, coordinate: node.x + node.width, step: 1 },
        { axis: 'y' as const, coordinate: node.y, step: -1 },
        { axis: 'y' as const, coordinate: node.y + node.height, step: 1 },
      ];
      const distances = faces.map(({ axis, coordinate }) => Math.hypot(
        join.x - (axis === 'x' ? coordinate : center.x),
        join.y - (axis === 'y' ? coordinate : center.y),
      ));
      const nearest = faces.map((face, index) => ({ ...face, distance: distances[index]! }))
        .sort((a, b) => a.distance - b.distance);
      for (const { axis, coordinate, step } of nearest) {
        const start = { ...center, [axis]: coordinate };
        const approach = { ...start, [axis]: coordinate + step * 4 };
        const route = routeOrthogonal(approach, join, [...clearance, expanded(node, 1)]);
        if (!route) continue;
        const joined = simplifyRoute([start, ...route, ...points.slice(joinIndex + 1)]);
        placed.points = reversed ? joined.reverse() : joined;
        return;
      }
    };
    reconnect(from, false);
    reconnect(to, true);
  }
  return captions;
}
