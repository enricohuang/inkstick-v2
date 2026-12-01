import type { DiagramNode, Member, MemberCompartment, MemberPresentation, TextStyle, Visibility } from './model.js';
import { boxedClassifierKinds } from './registry.js';

export const visibilitySymbols: Readonly<Record<Visibility, string>> = {
  public: '+', private: '-', protected: '#', package: '~',
};
const visibilityPrefixes = new Map(Object.entries(visibilitySymbols).map(([name, prefix]) => [prefix, name as Visibility]));

export function memberVisibility(member: Member): Visibility | undefined {
  return typeof member === 'string' ? visibilityPrefixes.get(member[0] ?? '') : member.visibility;
}

/** PlantUML Information Engineering “Entities” uses a single leading
 * star on a mandatory row. A double star can start a Creole caption.
 * The drawing flag is separate from UML Property multiplicity.
 * https://plantuml.com/ie-diagram */
export function memberMandatory(member: Member): boolean {
  return typeof member === 'string'
    ? member.startsWith('*') && !member.startsWith('**') && Boolean(member.slice(1).trim())
    : member.mandatory === true;
}

/** An Object slot can look like a method while retaining its Property
 * or Slot identity. UML 2.5.1 §§9.2.4.1 and 9.9.20 describe the separate
 * classifier compartments and the connection to the defining feature.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function memberDisplaysMethod(member: Member, operation: boolean, owner: Pick<DiagramNode, 'kind'>): boolean {
  if (typeof member === 'object' && member.displayKind !== undefined) return member.displayKind === 'method';
  return operation || owner.kind === 'object' && memberLine(member).text.includes('(');
}

export interface MemberText {
  text: string;
  italic?: boolean;
  underline?: boolean;
}

export function memberLine(member: Member, operation = false): MemberText {
  if (typeof member === 'string') return { text: member };
  const format = (value: string): MemberText => ({
    text: value, italic: member.abstract, underline: member.static,
  });
  if (member.display !== undefined) return format(member.display);
  let label = member.visibility ? `${visibilitySymbols[member.visibility]} ${member.name}` : member.name;
  if (operation || member.parameters) label += `(${(member.parameters ?? []).join(', ')})`;
  if (member.type) label += `: ${member.type}`;
  if (member.multiplicity) label += ` [${member.multiplicity}]`;
  if (member.value !== undefined) label += ` = ${member.value}`;
  return format(label);
}

/** Opaque body rows retain structured display flags and stable addresses
 * without acquiring the UML semantics of a Property or Operation. */
export function displayedBodyMember(node: DiagramNode, index: number): Member {
  const name = node.body[index]!;
  const presentation = node.bodyPresentations?.[index];
  return presentedMember(name, presentation);
}

export function presentedMember(value: string, presentation?: MemberPresentation): Member {
  return presentation ? { name: value, ...presentation, display: presentation.display ?? value } : value;
}

export interface MemberEntry {
  key: string;
  member: Member;
  operation: boolean;
  textStyle?: TextStyle;
}

/** Source-order addresses stay stable as captions wrap or view filters
 * remove rows. Drawing XMI and the renderers use the same addresses. */
export function compartmentMemberEntries(node: DiagramNode, compartment: MemberCompartment, groupIndex: number): MemberEntry[] {
  return compartment.rows.map((row, rowIndex) => {
    const key = `memberCompartments.${groupIndex}.rows.${rowIndex}`;
    if (row.kind !== 'literal') return { key, member: row.member, operation: row.kind === 'operation' };
    const operation = row.presentation?.displayKind === undefined
      ? node.kind === 'enumeration' && row.member.includes('(')
      : row.presentation.displayKind === 'method';
    return { key, member: presentedMember(row.member, row.presentation), operation, textStyle: row.textStyle };
  });
}

export function memberEntries(node: DiagramNode): MemberEntry[] {
  if (node.objectNotation === 'map') {
    return (node.mapEntries ?? []).map((entry, index) => ({ key: `mapEntries.${index}`, member: entry.key, operation: false }));
  }
  if (node.memberCompartments) {
    return node.memberCompartments.flatMap((group, index) => compartmentMemberEntries(node, group, index));
  }
  return [
    ...node.attributes.map((member, index) => ({ key: `attributes.${index}`, member, operation: false })),
    ...node.operations.map((member, index) => ({ key: `operations.${index}`, member, operation: true })),
    ...node.body.map((value, index) => {
      const member = displayedBodyMember(node, index);
      const displayKind = node.bodyPresentations?.[index]?.displayKind;
      const operation = displayKind === undefined
        ? (node.kind === 'enumeration' && value.includes('(')) || (node.kind === 'object' && memberLine(member).text.includes('('))
        : displayKind === 'method';
      return { key: `body.${index}`, member, operation };
    }),
  ];
}

/** PlantUML Class, “Note on field or method”, permits an authored name or
 * quoted signature. The same display spelling serves both row notes and
 * member arrows. Callers choose whether to search only visible rows.
 * https://plantuml.com/class-diagram */
export function selectedMember(node: DiagramNode, selector: string,
  accepts?: (entry: MemberEntry) => boolean): MemberEntry | undefined {
  return memberEntries(node).find(entry =>
    memberLine(entry.member, entry.operation).text.includes(selector) && (!accepts || accepts(entry)));
}

export function memberSelectorOwner(node: DiagramNode): boolean {
  return boxedClassifierKinds.some(kind => node.kind === kind) && !node.objectNotation &&
    !node.classifierSymbol && !node.interfaceNotation && !node.descriptionShape;
}
