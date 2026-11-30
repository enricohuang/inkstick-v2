import type { DiagramNode, Direction, GraphDiagram } from '../model.js';
import type { GraphLayout } from './graph.js';

/** PlantUML “Swimlanes” displays the sole arranged lane as a plain body.
 * The virtual owner remains available to clients inspecting layout data.
 * https://plantuml.com/activity-diagram-beta#dadd115c61036c7a */
export function singleSwimlaneView(diagram: GraphDiagram): { body: GraphDiagram; lane: DiagramNode } | undefined {
  if (diagram.layoutOptions?.swimlaneFrames !== 'multiple' || diagram.swimlanes?.length !== 1) return;
  const lane = diagram.nodes.find(node => node.id === diagram.swimlanes![0])!;
  const nodes = diagram.nodes.filter(node => node.id !== lane.id)
    .map(node => node.parent === lane.id ? { ...node, parent: undefined } : node);
  return { body: { ...diagram, swimlanes: undefined, nodes }, lane };
}

export function restoreSingleSwimlane(layout: GraphLayout, diagram: GraphDiagram, lane: DiagramNode, direction: Direction): GraphLayout {
  const children = new Set(diagram.nodes.filter(node => node.parent === lane.id).map(node => node.id));
  for (const vertex of layout.nodes) {
    if (children.has(vertex.node.id)) vertex.node = { ...vertex.node, parent: lane.id };
    vertex.depth++;
  }
  const boxes = [...layout.nodes, ...layout.annotations ?? [], ...layout.edges.flatMap(edge => edge.labels)];
  const points = [...layout.edges, ...layout.noteLinks ?? []].flatMap(edge => edge.points);
  const x = boxes.length ? Math.max(0, Math.min(...boxes.map(box => box.x), ...points.map(point => point.x))) : 0;
  const y = boxes.length ? Math.max(0, Math.min(...boxes.map(box => box.y), ...points.map(point => point.y))) : 0;
  const width = boxes.length ? Math.max(...boxes.map(box => box.x + box.width), ...points.map(point => point.x)) - x : 0;
  const height = boxes.length ? Math.max(...boxes.map(box => box.y + box.height), ...points.map(point => point.y)) - y : 0;
  layout.nodes.push({ node: lane, x, y, width, height, depth: 0, hasChildren: children.size > 0, ports: [],
    header: [], headerHeight: 0, compartments: [], lane: { columns: direction === 'down' || direction === 'up', headerSize: 0 },
    laneFrame: false, laneHeader: 0 });
  return layout;
}
