import type { ElkPort } from 'elkjs/lib/elk-api.js';
import type { Direction, GraphDiagram, Port } from '../model.js';
import { memberLine } from '../members.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { classifierBody } from './templates.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

type End = 'from' | 'to';
interface MeasuredQualifier {
  readonly id: string;
  readonly edgeIndex: number;
  readonly end: End;
  readonly owner: string;
  readonly lines: string[];
  readonly width: number;
  readonly height: number;
  readonly side: Port['side'];
}
export interface PlacedQualifier extends MeasuredQualifier {
  readonly x: number;
  readonly y: number;
}

const sides = { right: ['east', 'west'], left: ['west', 'east'], up: ['north', 'south'], down: ['south', 'north'] } as const;
const size = 15;
export const qualifierId = (index: number, end: End) => `qualifier-${index}-${end}`;

export function measureQualifiers(diagram: GraphDiagram, direction: Direction, text: TextMetrics): MeasuredQualifier[] {
  return diagram.edges.flatMap((edge, edgeIndex) => (['from', 'to'] as const).flatMap((end, index) => {
    const fields = end === 'from' ? edge.sourceQualifiers : edge.targetQualifiers;
    const display = end === 'from' ? edge.sourceQualifierLabel : edge.targetQualifierLabel;
    if (!fields && display === undefined) return [];
    const rows = display === undefined ? fields!.map(field => memberLine(field).text) : [display];
    const lines = rows.flatMap(row => wrapMeasured(row, 200, text, size));
    return [{
      id: qualifierId(edgeIndex, end),
      edgeIndex, end, owner: edge[end], lines,
      width: Math.max(48, ...lines.map(line => text.measure(line, size) + 24)),
      height: lines.length * LINE_HEIGHT + 16,
      side: sides[edge.layout?.direction ?? direction][index]!,
    }];
  }));
}

export function qualifierPort(q: MeasuredQualifier): ElkPort {
  return {
    id: q.id, width: q.width, height: q.height,
    layoutOptions: { 'elk.port.side': q.side.toUpperCase() },
  };
}

// UML 2.5.1 §11.5.4 places the qualifier outside the owning end's
// Classifier. ELK reserves its measured size as a layout port only.
// The canonical Association endpoint is still the Classifier.
export function placeQualifiers(
  node: PlacedNode, qualifiers: readonly MeasuredQualifier[], ports: readonly ElkPort[],
): PlacedQualifier[] {
  const body = classifierBody(node);
  return qualifiers.map(q => {
    const port = ports.find(item => item.id === q.id);
    if (port?.x === undefined || port.y === undefined) throw new Error(`Layout omitted qualifier ${q.id}.`);
    const across = q.side === 'north' || q.side === 'south';
    let x = node.x + port.x;
    let y = node.y + port.y;
    if (across) {
      const limit = q.side === 'north' && node.template ? node.width - node.template.width - 12 : body.width;
      x = Math.min(x, node.x + Math.max(0, limit - q.width));
      y = q.side === 'north' ? body.y - q.height : body.y + body.height;
    } else {
      x = q.side === 'west' ? node.x - q.width : node.x + body.width;
      const top = q.side === 'east' && node.template ? node.y + node.template.height + 8 : body.y;
      y = Math.max(top, Math.min(y, body.y + body.height - q.height));
    }
    return { ...q, x, y };
  });
}

export function attachQualifiers(qualifiers: readonly PlacedQualifier[], edges: readonly PlacedEdge[]): void {
  for (const q of qualifiers) {
    const tip = {
      x: q.x + (q.side === 'east' ? q.width : q.side === 'west' ? 0 : q.width / 2),
      y: q.y + (q.side === 'south' ? q.height : q.side === 'north' ? 0 : q.height / 2),
    };
    moveOrthogonalEnd(edges[q.edgeIndex]!.points, q.end, tip);
  }
}

export function drawQualifier(canvas: DrawingSurface, qualifier: PlacedQualifier, edgeId: string): void {
  const { id, end, owner, x, y, width, height, lines } = qualifier;
  canvas.group(`data-qualifier-edge="${escapeXml(edgeId)}" data-qualifier-owner="${escapeXml(owner)}" data-qualifier-end="${end}"`, () => {
    canvas.rectangle(x, y, width, height, id);
    lines.forEach((line, index) => canvas.text(line, x + 12, y + 8 + index * LINE_HEIGHT, size, 'left'));
  });
}
