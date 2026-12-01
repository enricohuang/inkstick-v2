import type { ElkNode } from 'elkjs/lib/elk-api.js';
import { associationBox } from '../association-box.js';
import type { EdgeStyle, GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { PlacedEdgeLabel } from './graph.js';
import type { CompactInterfaceGlyph } from './compact-interfaces.js';

export interface AssociationClassLink {
  edgeIndex: number;
  classifier: string;
  points: Point[];
  style?: EdgeStyle;
  label?: PlacedEdgeLabel;
  interfaceGlyphs?: CompactInterfaceGlyph[];
}

interface AssociationClassRoute {
  classifier: string;
  junction: string;
  tail: string;
  link: string;
}

export function associationClassRoutes(
  diagram: GraphDiagram,
  ids: ReadonlyMap<string, string>,
  root: ElkNode,
  nodes: readonly ElkNode[],
): Map<number, AssociationClassRoute> {
  const result = new Map<number, AssociationClassRoute>();
  const owners = new Map(diagram.nodes.map(node => [node.id, node.parent]));
  const boxes = new Map(nodes.map(node => [node.id, node]));
  for (const [index, edge] of diagram.edges.entries()) {
    const box = associationBox(edge);
    if (!box || edge.rankConstraint === false || edge.associationAttachment?.rankConstraint === false ||
      edge.associationAttachment?.layout) continue;
    const junction = `association-junction-${index}`;
    // UML 2.5.1 §11.5.4. The link must hit the Association path.
    // Route through an invisible junction in the box's scope, then join the two
    // pieces into one route with the original semantic ends and labels.
    const parent = owners.get(box);
    const container = parent === undefined ? root : boxes.get(ids.get(parent)!)!;
    (container.children ??= []).push({ id: junction, width: 0, height: 0 });
    result.set(index, {
      classifier: box, junction, tail: `association-tail-${index}`, link: `association-link-${index}`,
    });
  }
  return result;
}
