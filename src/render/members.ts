import { hasRichBlock } from '../rich-blocks.js';
import { displayedBodyMember, memberLine, visibilitySymbols } from '../members.js';
import type { DiagramNode, GraphDiagram, Hyperlink, Member, TextStyle, Visibility } from '../model.js';
import { LINE_HEIGHT, measureCaptionRows, type TextMetrics } from './text.js';
import { visibleMember, type ClassifierView } from './classifier-view.js';
import { measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';

export interface MeasuredMember extends StyledCaptionRow {
  key: string;
  leadingWidth: number;
  link?: Hyperlink;
  icon?: { visibility: Visibility; size: number };
}

const visibilities = Object.entries(visibilitySymbols) as [Visibility, string][];

export function measureCompartments(node: DiagramNode, diagram: GraphDiagram, text: TextMetrics, typography?: TextStyle,
  view?: ClassifierView): MeasuredMember[][] {
  const iconSize = diagram.visibilityIcons?.size ?? 6;
  const measure = (member: Member, key: string, operation: boolean): MeasuredMember[] => {
    const line = memberLine(member, operation);
    const literalPrefix = typeof member === 'object' && member.display !== undefined && member.literalPrefix;
    const allowBlocks = !literalPrefix && (typeof member === 'string' || member.display !== undefined);
    const blockSource = allowBlocks && text.richBlock && hasRichBlock(line.text);
    // Class member visibility is semantic. A raw heading or list in a
    // display row consumes its marker as caption syntax instead.
    const prefix = literalPrefix || blockSource ? undefined : visibilities.find(([, symbol]) => line.text.startsWith(symbol));
    const icon = iconSize && prefix ? { visibility: prefix[0], size: iconSize } : undefined;
    const label = icon ? line.text.slice(1).trimStart() : line.text;
    const emphasis = { italic: line.italic, underline: line.underline };
    const captions = typography ? measureStyledCaption(label, 360, text, typography, emphasis, allowBlocks)
      : measureCaptionRows(label, 360, text, undefined, emphasis, allowBlocks);
    const link = typeof member === 'object' ? member.link : undefined;
    return captions.map((caption, index) => ({
      ...line, ...caption, key,
      leadingWidth: icon ? iconSize + 11 : 0,
      ...(icon && index === 0 && { icon }),
      ...(link && { link }),
    }));
  };
  const visibleRows = (member: Member, key: string, operation: boolean) =>
    visibleMember(member, operation, node, view) ? measure(member, key, operation) : [];
  const body = () => node.body.flatMap((_, index) => visibleRows(displayedBodyMember(node, index), `body.${index}`, false));
  if (node.kind === 'state') {
    const behavior = [...body(), ...node.attributes.flatMap((member, index) => measure(member, `attributes.${index}`, false))];
    const constraints = node.constraints.flatMap((value, index) => measure(`{${value}}`, `constraints.${index}`, false));
    return [behavior, constraints].filter(rows => rows.length);
  }
  const rows: MeasuredMember[][] = [];
  const fields = node.attributes.flatMap((member, index) => visibleRows(member, `attributes.${index}`, false));
  // UML 2.5.1 §10.2.4 puts native EnumerationLiterals below Features.
  // A compact enumeration body with no Feature rows still draws one cell.
  if (node.kind === 'enumeration' && node.bodyPresentations === undefined) {
    fields.push(...body());
  }
  if (view?.attributes.visible !== false && (!view?.attributes.omitEmpty || fields.length)) rows.push(fields);
  if (node.kind !== 'object' && (node.kind !== 'enumeration' || node.operations.length) && view?.operations.visible !== false) {
    const methods = node.operations.flatMap((member, index) => visibleRows(member, `operations.${index}`, true));
    if (!view?.operations.omitEmpty || methods.length) rows.push(methods);
  }
  const separateLiterals = node.kind === 'enumeration' && node.bodyPresentations !== undefined;
  const bodyVisible = !view || view.attributes.visible ||
    node.kind !== 'object' && node.kind !== 'enumeration' && view.operations.visible;
  if (node.body.length && bodyVisible && (node.kind !== 'enumeration' || separateLiterals)) {
    const prose = body();
    if (prose.length) rows.push(prose);
  }
  if (node.constraints.length) rows.push(node.constraints.flatMap((value, index) => measure(`{${value}}`, `constraints.${index}`, false)));
  return separateLiterals ? rows.filter(section => section.length) : rows;
}

export function memberCompartmentHeight(rows: readonly MeasuredMember[]): number {
  const text = rows.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
  return Math.max(LINE_HEIGHT, text, ...rows.map(row => row.icon?.size ?? 0)) + 14;
}

/** A bound member can wrap across several measured lines in one compartment. */
export function memberRowBand(
  node: { readonly headerHeight: number; readonly compartments: readonly (readonly MeasuredMember[])[] },
  memberKey: string,
): { top: number; height: number } | undefined {
  let top = node.headerHeight;
  for (const rows of node.compartments) {
    const first = rows.findIndex(row => row.key === memberKey);
    if (first >= 0) {
      const from = rows.slice(0, first).reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), top + 7);
      const height = rows.filter(row => row.key === memberKey).reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      return { top: from, height };
    }
    top += memberCompartmentHeight(rows);
  }
}
