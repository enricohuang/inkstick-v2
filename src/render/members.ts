import { hasRichBlock } from '../rich-blocks.js';
import { withTextAppearance } from '../text-appearance.js';
import { compartmentMemberEntries, displayedBodyMember, memberDisplaysMethod, memberLine, memberMandatory, memberSelectorOwner, memberVisibility, visibilitySymbols } from '../members.js';
import type { DiagramNode, GraphDiagram, Hyperlink, Member, MemberCompartment, TextStyle, Visibility } from '../model.js';
import { escapeRichLiteral } from '../rich-text.js';
import type { DrawingSurface } from './canvas.js';
import { LINE_HEIGHT, measureCaptionRows, type TextMetrics } from './text.js';
import { combinedMemberPaneVisible, visibleMember, type ClassifierView } from './classifier-view.js';
import { measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { drawVisibilityGlyph, mandatoryGlyph, visibilityGlyph, type VisibilityGlyph } from './visibility-glyph.js';

export interface MeasuredMember extends StyledCaptionRow {
  key: string;
  leadingWidth: number;
  link?: Hyperlink;
  glyph?: VisibilityGlyph;
  terminalIcon?: { visibility: Visibility; size: number };
  captionOffset?: number;
}

export interface MemberCompartmentView {
  separator: MemberCompartment['separator'];
  titleLines: number;
  height: number;
  sourceIndex?: number;
}
interface MemberCompartments {
  rows: MeasuredMember[][];
  views?: MemberCompartmentView[];
}

export function measureCompartments(node: DiagramNode, diagram: GraphDiagram, text: TextMetrics, typography?: TextStyle,
  view?: ClassifierView): MemberCompartments {
  const iconSize = node.visibilityIcons?.size ?? diagram.visibilityIcons?.size ?? (text.terminal ? 6 : 10);
  const allowsMandatory = memberSelectorOwner(node);
  const measure = (member: Member, key: string, operation: boolean, localStyle?: TextStyle): MeasuredMember[] => {
    const line = memberLine(member, operation);
    const authored = typeof member === 'object' ? member : undefined;
    const literalPrefix = authored?.literalPrefix === true;
    const allowBlocks = !literalPrefix && (!authored || authored.display !== undefined);
    const blockSource = allowBlocks && text.richBlock && hasRichBlock(line.text);
    // Class member visibility is semantic. A raw heading or list in a
    // display row consumes its marker as caption syntax instead.
    const visibility = blockSource && !authored ? undefined : memberVisibility(member);
    const method = memberDisplaysMethod(member, operation, node);
    const mandatory = allowsMandatory && memberMandatory(member);
    const glyphAddress = { 'data-member-kind': method ? 'operation' : 'attribute', 'data-member-owner': node.id, 'data-member-key': key };
    const glyph = text.terminal ? undefined : mandatory ? mandatoryGlyph(iconSize, glyphAddress,
      diagram.visibilityIcons?.styles?.mandatory, node.visibilityIcons?.styles?.mandatory, authored?.mandatoryIconStyle)
      : visibility ? visibilityGlyph(visibility, method, glyphAddress, diagram.visibilityIcons, node.visibilityIcons, authored?.visibilityIconStyle) : undefined;
    const terminalIcon = !mandatory && visibility && text.terminal && iconSize ? { visibility, size: iconSize } : undefined;
    const symbol = visibility && visibilitySymbols[visibility];
    const hasSymbol = symbol && (line.text.startsWith(symbol) || visibility === 'private' && line.text.startsWith('−'));
    const printMinus = hasSymbol && visibility === 'private' && authored && authored.display === undefined && !text.terminal;
    let label = printMinus ? '−' + line.text.slice(1) : line.text;
    if (mandatory) {
      if (!authored) label = label.slice(1).trimStart();
      if (!glyph) label = (diagram.textFormat === 'creole' ? escapeRichLiteral('*') : '*') + label;
    } else if (!(literalPrefix && authored?.display !== undefined) && hasSymbol && (glyph || terminalIcon)) label = line.text.slice(1).trimStart();
    if (diagram.textFormat === 'creole' && (literalPrefix || visibility) && /^[#~]/.test(label))
      label = escapeRichLiteral(label[0]!) + label.slice(1);
    const emphasis = { italic: line.italic, underline: line.underline };
    // UML 2.5.1 §9.2.4.1 places member notation within its classifier
    // compartment. The authored row key keeps local typography attached
    // to the same member through wrapping and visibility filtering.
    // An explicit body or literal row style takes precedence over the
    // shared presentation so existing local overrides still apply.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const appearance = localStyle ?? authored?.textStyle;
    const style = appearance && !text.terminal ? withTextAppearance(typography, appearance) : typography;
    const captions = style ? measureStyledCaption(label, 360, text, style, emphasis, allowBlocks)
      : measureCaptionRows(label, 360, text, undefined, emphasis, allowBlocks);
    const leadingWidth = glyph ? glyph.envelope + 6 : terminalIcon ? iconSize + 11 : 0;
    return captions.map((caption, index) => {
      const rowGlyph = index === 0 ? glyph : undefined;
      const height = caption.height ?? LINE_HEIGHT;
      const rowHeight = Math.max(height, rowGlyph?.envelope ?? 0);
      return { ...line, ...caption, key, leadingWidth, height: rowHeight,
        ...(rowGlyph && { glyph: rowGlyph, captionOffset: (rowHeight - height) / 2 }),
        ...(terminalIcon && index === 0 && { terminalIcon }), ...(authored?.link && { link: authored.link }) };
    });
  };
  const visibleRows = (member: Member, key: string, operation: boolean, style?: TextStyle) =>
    visibleMember(member, operation, node, view) ? measure(member, key, operation, style) : [];
  const body = () => node.body.flatMap((_, index) =>
    visibleRows(displayedBodyMember(node, index), `body.${index}`, false, node.bodyTextStyles?.[index]));
  if (node.memberCompartments) {
    const rows: MeasuredMember[][] = [], views: MemberCompartmentView[] = [];
    const visible = combinedMemberPaneVisible(node, view);
    // PlantUML “Advanced class body”. Leave room for the header
    // divider even when the first authored section starts with a
    // separator. Stable row keys refer to source order through filtering.
    // https://plantuml.com/class-diagram
    if (visible && node.memberCompartments[0]?.separator !== 'none') {
      rows.push([]);
      views.push({ separator: 'none', titleLines: 0, height: 14 });
    }
    if (visible) node.memberCompartments.forEach((group, sourceIndex) => {
      const path = 'memberCompartments.' + sourceIndex;
      const title = group.title?.trim() ? measureStyledCaption(group.title, 300, text, { size: 15, alignment: 'center' }, {})
        .map(row => ({ ...row, key: path + '.title', leadingWidth: 0 })) : [];
      const body = compartmentMemberEntries(node, group, sourceIndex).flatMap(({ member, key, operation, textStyle }) =>
        visibleMember(member, operation, node, view) ? measure(member, key, operation, textStyle) : []);
      const titleHeight = title.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      const bodyHeight = body.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      rows.push([...title, ...body]);
      views.push({ separator: group.separator, titleLines: title.length, sourceIndex,
        height: title.length ? titleHeight + bodyHeight + 18 : Math.max(group.separator === 'none' ? 0 : 14, bodyHeight) + 14 });
    });
    if (node.constraints.length) {
      const constraints = node.constraints.flatMap((value, index) => measure(`{${value}}`, 'constraints.' + index, false));
      rows.push(constraints);
      views.push({ separator: 'solid', titleLines: 0, height: memberCompartmentHeight(constraints) });
    }
    return { rows, views };
  }
  if (node.kind === 'state') {
    const behavior = [...body(), ...node.attributes.flatMap((member, index) => measure(member, `attributes.${index}`, false))];
    const constraints = node.constraints.flatMap((value, index) => measure(`{${value}}`, `constraints.${index}`, false));
    return { rows: [behavior, constraints].filter(rows => rows.length) };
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
  return { rows: separateLiterals ? rows.filter(section => section.length) : rows };
}

export function memberCompartmentHeight(rows: readonly MeasuredMember[]): number {
  const text = rows.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
  return Math.max(LINE_HEIGHT, text, ...rows.map(row => row.terminalIcon?.size ?? 0)) + 14;
}

/** The glyph belongs to one source row even when its text wraps. The
 * full row height participates in note and relationship receptions. */
export function drawMemberVisibility(canvas: DrawingSurface, row: MeasuredMember, x: number, top: number, owner: string): void {
  if (row.glyph) drawVisibilityGlyph(canvas, row.glyph, x, top + (row.height ?? LINE_HEIGHT) / 2, `${owner}:${row.key}`);
  if (row.terminalIcon) canvas.visibilityIcon(x, top + 7, row.terminalIcon.size, row.terminalIcon.visibility);
}

/** A bound member can wrap across several measured lines in one compartment. */
export function memberRowBand(
  node: { readonly headerHeight: number; readonly compartments: readonly (readonly MeasuredMember[])[];
    readonly compartmentViews?: readonly MemberCompartmentView[] },
  memberKey: string,
): { top: number; height: number } | undefined {
  let top = node.headerHeight;
  for (const [index, rows] of node.compartments.entries()) {
    const view = node.compartmentViews?.[index];
    const first = rows.findIndex(row => row.key === memberKey);
    if (first >= 0) {
      const from = rows.slice(0, first).reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), top + (view?.titleLines ? 12 : 7));
      const height = rows.filter(row => row.key === memberKey).reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      return { top: from, height };
    }
    top += view?.height ?? memberCompartmentHeight(rows);
  }
}
