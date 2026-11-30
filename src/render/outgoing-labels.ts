import type { DiagramNode, Direction, GraphDiagram, TextStyle } from '../model.js';
import { resolveStyle } from '../styles.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import { rejoinNodeBody, type Rectangle } from './orthogonal-routing.js';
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
  // The measured edge index stays unchanged when its endpoint moves
  // from the transparent caption unit to its real decision body.
  for (const placed of edges) {
    const { from, to } = placed.edge;
    const reconnect = (owner: string, reversed: boolean) => {
      const position = positioned.get(owner);
      if (!position) return;
      const points = reversed ? placed.points.slice().reverse() : placed.points;
      const lead = rejoinNodeBody(points, position.node, captions);
      if (lead) placed.points = reversed ? lead.reverse() : lead;
    };
    reconnect(from, false);
    reconnect(to, true);
  }
  return captions;
}
