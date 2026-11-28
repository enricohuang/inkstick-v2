import type { ElkPort } from 'elkjs/lib/elk-api.js';
import type { Direction, GraphDiagram, Port, StyleRule } from '../model.js';
import { memberLine } from '../members.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface } from './canvas.js';
import { matchingGraphTextRules, textFromRules } from './graph-text-rules.js';
import { drawStyledCaption, measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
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
  readonly styledRows?: StyledCaptionRow[];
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

export function measureQualifiers(diagram: GraphDiagram, direction: Direction, text: TextMetrics, orderedRules: readonly StyleRule[]): MeasuredQualifier[] {
  const qualifierRules = orderedRules.filter(({ selector }) => selector.target === 'qualifier');
  const owners = new Map(diagram.nodes.map(node => [node.id, node]));
  return diagram.edges.flatMap((edge, edgeIndex) => (['from', 'to'] as const).flatMap((end, index) => {
    const role = end === 'from' ? 'source' : 'target';
    const fields = edge[`${role}Qualifiers`];
    const display = edge[`${role}QualifierLabel`];
    if (!fields && display === undefined) return [];
    // The Classifier at this end supplies the selector subject (UML 2.5.1
    // §11.5.4). The edge's local style changes only this caption.
    const owner = edge[end];
    const inherited = textFromRules(matchingGraphTextRules(qualifierRules, owners.get(owner)), ['qualifier']);
    const selected = withTextAppearance(inherited, edge[`${role}QualifierTextStyle`] ?? {});
    const rows = display === undefined ? fields!.map(field => memberLine(field).text) : [display];
    const styledRows = !text.terminal && Object.keys(selected).length
      ? rows.flatMap(row => measureStyledCaption(row, 200, text, { size, ...selected }, {})) : undefined;
    const lines = styledRows?.map(row => row.text) ?? rows.flatMap(row => wrapMeasured(row, 200, text, size));
    const widths = styledRows?.map(row => row.width ?? 0) ?? lines.map(line => text.measure(line, size));
    const height = styledRows?.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0) ?? lines.length * LINE_HEIGHT;
    return [{
      id: qualifierId(edgeIndex, end),
      edgeIndex, end, owner, lines, ...(styledRows && { styledRows }),
      width: Math.max(48, ...widths.map(width => width + 24)), height: height + 16,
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
  const { id, end, owner, x, y, width, height, lines, styledRows } = qualifier;
  canvas.group(`data-qualifier-edge="${escapeXml(edgeId)}" data-qualifier-owner="${escapeXml(owner)}" data-qualifier-end="${end}"`, () => {
    canvas.rectangle(x, y, width, height, id);
    if (styledRows) {
      let top = y + 8;
      for (const row of styledRows) {
        drawStyledCaption(canvas, row, x + 12, x + width - 12, top, 'left');
        top += row.height ?? LINE_HEIGHT;
      }
    } else lines.forEach((line, index) => canvas.text(line, x + 12, y + 8 + index * LINE_HEIGHT, size, 'left'));
  });
}
