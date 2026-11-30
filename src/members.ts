import type { DiagramNode, Member, MemberPresentation, Visibility } from './model.js';

export const visibilitySymbols: Readonly<Record<Visibility, string>> = {
  public: '+', private: '-', protected: '#', package: '~',
};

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
  return presentation ? { name: value, display: value, ...presentation } : value;
}
