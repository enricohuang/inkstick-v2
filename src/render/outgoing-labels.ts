import type { DiagramNode, Direction, GraphDiagram, TextStyle } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import { externalConditionCaption, workflowMergeLine } from './workflow.js';
import { resolveStyle } from '../styles.js';
import type { GraphLayout, PlacedNode } from './graph.js';
import { rejoinNodeBody, type Rectangle } from './orthogonal-routing.js';
import { measureStyledCaption, styledCaptionExtent, type StyledCaptionRow } from './styled-caption.js';
import type { TextMetrics } from './text.js';

export interface WorkflowAnnotation extends Rectangle {
  node: string;
  role: 'outgoing-label' | 'control-specification' | 'condition-caption';
  lines: string[];
  styledRows: StyledCaptionRow[];
}

export interface WorkflowCaptionFootprint {
  body: Rectangle;
  captions: Omit<WorkflowAnnotation, 'node'>[];
}

export function outgoingLabelStyle(diagram: GraphDiagram, node: DiagramNode): TextStyle | undefined {
  if (!node.outgoingLabel) return;
  return resolveStyle(diagram, { target: 'edge', kind: 'control-flow', labelPlacement: 'adjacent' },
    node.outgoingLabelStyle && { text: node.outgoingLabelStyle })?.text;
}

const controlKinds = new Set<DiagramNode['kind']>(['fork', 'join', 'synchronization', 'split', 'split-merge', 'flow-connector', 'merge', 'decision']);

/** UML 2.5.1 §§15.3.3.4 and 15.3.4.2 describe join specifications
 * separately from the bar and its semantic incident flows. Caption
 * space enters provider layout, then routes rejoin the actual body.
 * A PlantUML while-exit cue uses the same measured footprint.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/activity-diagram-beta#04a96ae1910f3c8a */
export function reserveWorkflowCaptions<T extends Pick<PlacedNode, 'node' | 'width' | 'height'>>(
  measured: T, diagram: GraphDiagram, direction: Direction, text: TextMetrics,
): T & { workflowCaptionFootprint?: WorkflowCaptionFootprint } {
  const { node, width, height } = measured;
  const captions: WorkflowCaptionFootprint['captions'] = [];
  const gap = 14;
  let balancedLeft = 0;
  const caption = node.label ?? node.id;
  const external = externalConditionCaption(node);
  if ((external || workflowMergeLine(node)) && caption) {
    // PlantUML Activity “Condition Style” places an external caption
    // above and to the right of the diamond. Reserve the same width to
    // its left so layout aligns the diamond with its adjacent ranks.
    // The convergence line instead puts its caption below the stroke.
    // https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02
    // https://plantuml.com/activity-diagram-beta#27fee13230d4c6de
    const appearance = text.terminal ? {} : withTextAppearance(node.style?.text, node.headerTextStyle ?? {});
    const alignment = external ? 'left' : 'center';
    const styledRows = measureStyledCaption(caption, 330, text, { size: 15, alignment, ...appearance }, {});
    const extent = styledCaptionExtent(styledRows);
    const captionWidth = extent.width + 12;
    balancedLeft = external ? -captionWidth - 18 : 0;
    captions.push({ ...extent, width: captionWidth, x: external ? width + 18 : (width - captionWidth) / 2,
      y: external ? -extent.height - 12 : height + 12, role: 'condition-caption',
      lines: styledRows.map(row => row.text), styledRows });
  }
  if (node.outgoingLabel) {
    const style = outgoingLabelStyle(diagram, node);
    const styledRows = measureStyledCaption(node.outgoingLabel, 240, text, { size: 14, ...style }, {}, false);
    const extent = styledCaptionExtent(styledRows);
    const captionWidth = extent.width + 12;
    const captionHeight = extent.height;
    const x = direction === 'left' ? -captionWidth - gap : direction === 'right' ? width + gap : (width - captionWidth) / 2;
    const y = direction === 'up' ? -captionHeight - gap : direction === 'down' ? height + gap : (height - captionHeight) / 2;
    captions.push({
      x, y, width: captionWidth, height: captionHeight,
      role: 'outgoing-label', lines: styledRows.map(row => row.text), styledRows,
    });
  }
  if (node.constraints.length && controlKinds.has(node.kind) &&
    ['activity', 'flowchart', 'interaction-overview'].includes(diagram.type)) {
    const styledRows = node.constraints.flatMap(value => measureStyledCaption(`{${value}}`, 200,
      text, { size: 14, ...node.style?.text }, {}, false));
    const extent = styledCaptionExtent(styledRows);
    const captionWidth = extent.width + 12, captionHeight = extent.height;
    const vertical = direction === 'up' || direction === 'down';
    const x = vertical ? Math.max(width, ...captions.map(caption => caption.x + caption.width)) + gap : (width - captionWidth) / 2;
    const y = vertical ? (height - captionHeight) / 2 : Math.max(height, ...captions.map(caption => caption.y + caption.height)) + gap;
    captions.push({
      x, y, width: captionWidth, height: captionHeight,
      role: 'control-specification', lines: styledRows.map(row => row.text), styledRows,
    });
  }
  if (!captions.length) return measured;
  const left = Math.min(balancedLeft, ...captions.map(caption => caption.x));
  const top = Math.min(0, ...captions.map(caption => caption.y));
  return {
    ...measured,
    width: Math.max(width, ...captions.map(caption => caption.x + caption.width)) - left,
    height: Math.max(height, ...captions.map(caption => caption.y + caption.height)) - top,
    workflowCaptionFootprint: {
      body: { x: -left, y: -top, width, height },
      captions: captions.map(caption => ({ ...caption, x: caption.x - left, y: caption.y - top })),
    },
  };
}

export function placeWorkflowCaptions(nodes: GraphLayout['nodes'], edges: GraphLayout['edges']): WorkflowAnnotation[] {
  const positioned = new Map<string, PlacedNode>();
  const captions: WorkflowAnnotation[] = [];
  for (const node of nodes) {
    const footprint = node.workflowCaptionFootprint;
    if (!footprint) continue;
    const { body } = footprint;
    for (const caption of footprint.captions)
      captions.push({ ...caption, node: node.node.id, x: node.x + caption.x, y: node.y + caption.y });
    positioned.set(node.node.id, node);
    Object.assign(node, body, { x: node.x + body.x, y: node.y + body.y });
    delete node.workflowCaptionFootprint;
  }
  if (!positioned.size) return [];

  // The measured edge index stays unchanged when its endpoint moves
  // from the transparent caption unit to its real control-node body.
  for (const placed of edges) {
    const { from, to } = placed.edge;
    const reconnect = (owner: string, reversed: boolean) => {
      const position = positioned.get(owner);
      if (!position) return;
      const points = reversed ? placed.points.slice().reverse() : placed.points;
      const lead = rejoinNodeBody(points, position, captions);
      if (lead) placed.points = reversed ? lead.reverse() : lead;
    };
    reconnect(from, false);
    reconnect(to, true);
  }
  return captions;
}
