import type { DiagramInput, EdgeOptions, NodeOptions, Participant, SequenceEventInput, TextStyle } from './model.js';

type FontSlot = { style: TextStyle; path: string };

type FontStyles = Pick<DiagramInput, 'titleStyle' | 'header' | 'footer' | 'caption' | 'legend' | 'notices' | 'styleRules'> & {
  nodes?: readonly NodeOptions[];
  participants?: readonly Pick<Participant, 'style' | 'spotStyle' | 'stereotypeTextStyle'>[];
  edges?: readonly EdgeOptions[];
  events?: readonly SequenceEventInput[];
};

function* noteFontSlots(events: readonly SequenceEventInput[], prefix: string): Generator<FontSlot> {
  for (const [index, event] of events.entries()) {
    const path = `${prefix}.${index}`;
    if (event.type === 'note' && event.style?.text) yield { style: event.style.text, path: path + '.style.text.font' };
    if (event.type === 'group') yield* noteFontSlots(event.events, path + '.events');
    if (event.type === 'fragment') for (const [operand, branch] of event.operands.entries())
      yield* noteFontSlots(branch.events, `${path}.operands.${operand}.events`);
  }
}

/** Use the same font slots for source lowering and canonical validation. */
export function* styleFontSlots(diagram: FontStyles): Generator<FontSlot> {
  if (diagram.titleStyle?.text) yield { style: diagram.titleStyle.text, path: 'titleStyle.text.font' };
  for (const role of ['header', 'footer', 'caption', 'legend'] as const) {
    const style = diagram[role]?.style?.text;
    if (style) yield { style, path: role + '.style.text.font' };
  }
  for (const [index, notice] of (diagram.notices ?? []).entries()) {
    if (notice.style?.text) yield { style: notice.style.text, path: `notices.${index}.style.text.font` };
  }
  for (const [index, rule] of (diagram.styleRules ?? []).entries()) {
    if ('text' in rule.style && rule.style.text) yield { style: rule.style.text, path: `styleRules.${index}.style.text.font` };
  }
  for (const [index, node] of (diagram.nodes ?? []).entries()) {
    if (node.style?.text) yield { style: node.style.text, path: `nodes.${index}.style.text.font` };
    if (node.spotStyle?.text) yield { style: node.spotStyle.text, path: `nodes.${index}.spotStyle.text.font` };
    for (const role of ['headerTextStyle', 'memberTextStyle', 'stereotypeTextStyle'] as const) {
      if (node[role]) yield { style: node[role], path: `nodes.${index}.${role}.font` };
    }
    for (const [row, style] of Object.entries(node.bodyTextStyles ?? {})) {
      yield { style, path: `nodes.${index}.bodyTextStyles.${row}.font` };
    }
    for (const kind of ['attributes', 'operations'] as const) {
      for (const [row, member] of (node[kind] ?? []).entries()) {
        if (typeof member === 'object' && member.textStyle)
          yield { style: member.textStyle, path: `nodes.${index}.${kind}.${row}.textStyle.font` };
      }
    }
    for (const [group, compartment] of (node.memberCompartments ?? []).entries()) {
      for (const [indexInGroup, row] of (compartment.rows ?? []).entries()) {
        const path = `nodes.${index}.memberCompartments.${group}.rows.${indexInGroup}`;
        if (row.kind === 'literal' && row.textStyle) yield { style: row.textStyle, path: path + '.textStyle.font' };
        if (row.kind !== 'literal' && typeof row.member === 'object' && row.member.textStyle)
          yield { style: row.member.textStyle, path: path + '.member.textStyle.font' };
      }
    }
    for (const [portIndex, port] of (node.ports ?? []).entries()) {
      if (port.style?.text) yield { style: port.style.text, path: `nodes.${index}.ports.${portIndex}.style.text.font` };
    }
  }
  for (const [index, participant] of (diagram.participants ?? []).entries()) {
    if (participant.style?.text) yield { style: participant.style.text, path: 'participants.' + index + '.style.text.font' };
    if (participant.stereotypeTextStyle)
      yield { style: participant.stereotypeTextStyle, path: 'participants.' + index + '.stereotypeTextStyle.font' };
    if (participant.spotStyle?.text) yield { style: participant.spotStyle.text, path: `participants.${index}.spotStyle.text.font` };
  }
  for (const [index, edge] of (diagram.edges ?? []).entries()) {
    if (edge.style?.text) yield { style: edge.style.text, path: `edges.${index}.style.text.font` };
    for (const role of ['sourceQualifierTextStyle', 'targetQualifierTextStyle'] as const) {
      if (edge[role]) yield { style: edge[role], path: `edges.${index}.${role}.font` };
    }
  }
  if (diagram.events) yield* noteFontSlots(diagram.events, 'events');
}
