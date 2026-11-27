import { memberLine, visibilitySymbols, type MemberText } from '../members.js';
import type { DiagramNode, GraphDiagram, Member, Visibility } from '../model.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

export interface MeasuredMember extends MemberText {
  key: string;
  leadingWidth: number;
  icon?: { visibility: Visibility; size: number };
}

const visibilities = Object.entries(visibilitySymbols) as [Visibility, string][];

export function measureCompartments(node: DiagramNode, diagram: GraphDiagram, text: TextMetrics): MeasuredMember[][] {
  const iconSize = diagram.visibilityIcons?.size ?? 6;
  const measure = (member: Member, key: string, operation: boolean): MeasuredMember[] => {
    const line = memberLine(member, operation);
    const literalPrefix = typeof member === 'object' && member.display !== undefined && member.literalPrefix;
    const prefix = literalPrefix ? undefined : visibilities.find(([, symbol]) => line.text.startsWith(symbol));
    const icon = iconSize && prefix ? { visibility: prefix[0], size: iconSize } : undefined;
    const label = icon ? line.text.slice(1).trimStart() : line.text;
    return wrapMeasured(label, 360, text).map((value, index) => ({
      ...line, text: value, key,
      leadingWidth: icon ? iconSize + 11 : 0,
      ...(icon && index === 0 && { icon }),
    }));
  };
  if (node.kind === 'state') {
    const behavior = node.body.flatMap((member, index) => measure(member, `body.${index}`, false));
    const constraints = node.constraints.flatMap((value, index) => measure(`{${value}}`, `constraints.${index}`, false));
    return [behavior, constraints].filter(rows => rows.length);
  }
  const rows = [node.attributes.flatMap((member, index) => measure(member, `attributes.${index}`, false))];
  if (node.kind === 'enumeration') {
    rows[0]!.push(...node.body.flatMap((member, index) => measure(member, `body.${index}`, false)));
  }
  if (node.kind !== 'object' && (node.kind !== 'enumeration' || node.operations.length)) {
    rows.push(node.operations.flatMap((member, index) => measure(member, `operations.${index}`, true)));
  }
  if (node.kind !== 'enumeration' && node.body.length) rows.push(node.body.flatMap((member, index) => measure(member, `body.${index}`, false)));
  if (node.constraints.length) rows.push(node.constraints.flatMap((value, index) => measure(`{${value}}`, `constraints.${index}`, false)));
  return rows;
}

export function memberCompartmentHeight(rows: readonly MeasuredMember[]): number {
  return Math.max(LINE_HEIGHT, rows.length * LINE_HEIGHT, ...rows.map(row => row.icon?.size ?? 0)) + 14;
}
