import type { DiagramEdge, DiagramNode, FlowAnchor, GraphDiagram } from '../model.js';
import type { GraphLayout } from './graph.js';
import type { Point } from './canvas.js';
import { splitWorkflowShafts, type FlowRouteEdge } from './workflow-shafts.js';

interface FlowAnchorProjection {
  diagram: GraphDiagram;
  anchors: ReadonlyMap<string, FlowAnchor>;
}

/**
 * Rank invisible positions in the same measured graph as the authored
 * workflow. This makes a position follow its lane or partition through
 * local and compound layout. PlantUML Activity, “Goto and Label
 * Processing”, uses labels to reserve empty alignment positions.
 * https://plantuml.com/activity-diagram-beta#goto-and-label-processing-label-goto
 */
export function projectFlowAnchors(diagram: GraphDiagram, maskedFrames: ReadonlySet<string>): FlowAnchorProjection {
  const anchors = new Map(diagram.flowAnchors?.map(anchor => [anchor.id, anchor]));
  if (!anchors.size) return { diagram, anchors };
  const nodes = new Set(diagram.nodes.map(node => node.id));
  const dependents = new Map<string, string[]>();
  const pruned: string[] = [];
  for (const anchor of anchors.values()) {
    if ((anchor.parent && (!nodes.has(anchor.parent) || maskedFrames.has(anchor.parent))) ||
        (anchor.before && !nodes.has(anchor.before))) pruned.push(anchor.id);
    for (const predecessor of anchor.after ?? []) {
      if (nodes.has(predecessor)) continue;
      if (!anchors.has(predecessor)) pruned.push(anchor.id);
      const following = dependents.get(predecessor);
      if (following) following.push(anchor.id);
      else dependents.set(predecessor, [anchor.id]);
    }
  }
  // A removed predecessor invalidates its downstream positions as well.
  for (const id of pruned) {
    if (anchors.delete(id)) pruned.push(...dependents.get(id) ?? []);
  }
  if (!anchors.size) return { diagram, anchors };

  const boxes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const rank = (from: string, to: string): DiagramEdge => ({
    from, to, kind: 'view-connection', style: { hidden: true },
  });
  for (const [id, anchor] of anchors) {
    boxes.push({ id, parent: anchor.parent, kind: 'group', label: '',
      attributes: [], operations: [], body: [], constraints: [], ports: [] });
    for (const predecessor of anchor.after ?? []) edges.push(rank(predecessor, id));
    if (anchor.before) edges.push(rank(id, anchor.before));
  }
  const retainedEdges = new Set(diagram.edges.map(edge => edge.id));
  const jumps = (diagram.flowJumps ?? []).filter(jump => anchors.has(jump.to) &&
    (nodes.has(jump.from) || anchors.has(jump.from)) && (!jump.edge || retainedEdges.has(jump.edge)));
  return {
    anchors, diagram: { ...diagram, nodes: [...diagram.nodes, ...boxes],
      edges: splitWorkflowShafts(diagram.edges, edges, anchors, jumps) },
  };
}

/** The router contacts each side of a tiny box. Join both contacts at
 * its center so a workflow shaft continues through an unpainted position. */
export function connectFlowShafts(layout: GraphLayout, anchors: ReadonlyMap<string, FlowAnchor>): void {
  if (!anchors.size) return;
  const centers = new Map(layout.nodes.flatMap(({ node, x, y, width, height }) =>
    anchors.has(node.id) ? [[node.id, { x: x + width / 2, y: y + height / 2 }] as const] : []));
  const extension = (contact: Point, center: Point): Point[] => {
    if (contact.x === center.x && contact.y === center.y) return [];
    return contact.x === center.x || contact.y === center.y
      ? [center] : [{ x: center.x, y: contact.y }, center];
  };
  for (const placed of layout.edges) {
    const edge: FlowRouteEdge = placed.edge;
    if (!edge.flowTerminals || placed.points.length < 2) continue;
    const start = centers.get(edge.from);
    const end = centers.get(edge.to);
    if (start) placed.points.unshift(...extension(placed.points[0]!, start).reverse());
    if (end) placed.points.push(...extension(placed.points.at(-1)!, end));
  }
}

export function finishFlowAnchors(layout: GraphLayout, anchors: ReadonlyMap<string, FlowAnchor>): GraphLayout {
  if (!anchors.size) return layout;
  const positions: NonNullable<GraphLayout['flowAnchors']> = [];
  layout.nodes = layout.nodes.filter(({ node, x, y, width, height }) => {
    const anchor = anchors.get(node.id);
    if (anchor) positions.push({ anchor, x: x + width / 2, y: y + height / 2 });
    return !anchor;
  });
  for (const placed of layout.edges) {
    const edge: FlowRouteEdge = placed.edge;
    if (anchors.has(edge.from) || anchors.has(edge.to)) placed.derived = edge.flowView ?? 'flow-anchor';
    if (edge.semanticEdge !== undefined) placed.semanticEdge = edge.semanticEdge;
  }
  layout.flowAnchors = positions;
  return layout;
}
