import type { DiagramInput, EdgeOptions, NodeOptions, Participant, SequenceEventInput, TextStyle, TimingInput } from './model.js';

type TextSlot = { style: TextStyle; path: string };
type FontField = 'font' | 'monospacedFont';

type FontStyles = Pick<DiagramInput, 'titleStyle' | 'header' | 'footer' | 'caption' | 'legend' | 'notices' | 'styleRules' | 'mainframe'> & {
  nodes?: readonly NodeOptions[];
  participants?: readonly Pick<Participant, 'style' | 'spotStyle' | 'stereotypeTextStyle'>[];
  edges?: readonly EdgeOptions[];
  events?: readonly SequenceEventInput[];
} & Partial<Pick<TimingInput, 'tracks' | 'messages' | 'notes' | 'constraints' | 'highlights' | 'timeAxisStyle'>>;

function* sequenceTextSlots(events: readonly SequenceEventInput[], prefix: string): Generator<TextSlot> {
  for (const [index, event] of events.entries()) {
    const path = `${prefix}.${index}`;
    if ('style' in event && event.style?.text) yield { style: event.style.text, path: path + '.style.text' };
    if ('headerStyle' in event && event.headerStyle?.text)
      yield { style: event.headerStyle.text, path: path + '.headerStyle.text' };
    if ('labelTextStyle' in event && event.labelTextStyle)
      yield { style: event.labelTextStyle, path: path + '.labelTextStyle' };
    if (event.type === 'group') yield* sequenceTextSlots(event.events, path + '.events');
    if (event.type === 'fragment') for (const [operand, branch] of event.operands.entries()) {
      const branchPath = `${path}.operands.${operand}`;
      if (branch.style?.text) yield { style: branch.style.text, path: branchPath + '.style.text' };
      yield* sequenceTextSlots(branch.events, branchPath + '.events');
    }
  }
}

function* textStyleSlots(diagram: FontStyles): Generator<TextSlot> {
  if (diagram.titleStyle?.text) yield { style: diagram.titleStyle.text, path: 'titleStyle.text' };
  for (const role of ['header', 'footer', 'caption', 'legend'] as const) {
    const style = diagram[role]?.style?.text;
    if (style) yield { style, path: role + '.style.text' };
  }
  if (diagram.mainframe) {
    const { style, headerStyle, labelTextStyle } = diagram.mainframe;
    if (style?.text) yield { style: style.text, path: 'mainframe.style.text' };
    if (headerStyle?.text) yield { style: headerStyle.text, path: 'mainframe.headerStyle.text' };
    if (labelTextStyle) yield { style: labelTextStyle, path: 'mainframe.labelTextStyle' };
  }
  for (const [index, notice] of (diagram.notices ?? []).entries()) {
    if (notice.style?.text) yield { style: notice.style.text, path: `notices.${index}.style.text` };
  }
  for (const [index, rule] of (diagram.styleRules ?? []).entries()) {
    if ('text' in rule.style && rule.style.text) yield { style: rule.style.text, path: `styleRules.${index}.style.text` };
  }
  for (const [index, node] of (diagram.nodes ?? []).entries()) {
    if (node.style?.text) yield { style: node.style.text, path: `nodes.${index}.style.text` };
    if (node.spotStyle?.text) yield { style: node.spotStyle.text, path: `nodes.${index}.spotStyle.text` };
    for (const role of ['headerTextStyle', 'memberTextStyle', 'stereotypeTextStyle', 'outgoingLabelStyle'] as const) {
      if (node[role]) yield { style: node[role], path: `nodes.${index}.${role}` };
    }
    for (const [row, style] of Object.entries(node.bodyTextStyles ?? {})) {
      yield { style, path: `nodes.${index}.bodyTextStyles.${row}` };
    }
    for (const [row, presentation] of Object.entries(node.bodyPresentations ?? {})) {
      if (presentation.textStyle) yield { style: presentation.textStyle, path: `nodes.${index}.bodyPresentations.${row}.textStyle` };
    }
    for (const kind of ['attributes', 'operations'] as const) {
      for (const [row, member] of (node[kind] ?? []).entries()) {
        if (typeof member === 'object' && member.textStyle)
          yield { style: member.textStyle, path: `nodes.${index}.${kind}.${row}.textStyle` };
      }
    }
    for (const [group, compartment] of (node.memberCompartments ?? []).entries()) {
      for (const [indexInGroup, row] of (compartment.rows ?? []).entries()) {
        const path = `nodes.${index}.memberCompartments.${group}.rows.${indexInGroup}`;
        if (row.kind === 'literal' && row.textStyle) yield { style: row.textStyle, path: path + '.textStyle' };
        if (row.kind === 'literal' && row.presentation?.textStyle)
          yield { style: row.presentation.textStyle, path: path + '.presentation.textStyle' };
        if (row.kind !== 'literal' && typeof row.member === 'object' && row.member.textStyle)
          yield { style: row.member.textStyle, path: path + '.member.textStyle' };
      }
    }
    for (const [portIndex, port] of (node.ports ?? []).entries()) {
      if (port.style?.text) yield { style: port.style.text, path: `nodes.${index}.ports.${portIndex}.style.text` };
    }
  }
  for (const [index, participant] of (diagram.participants ?? []).entries()) {
    if (participant.style?.text) yield { style: participant.style.text, path: 'participants.' + index + '.style.text' };
    if (participant.stereotypeTextStyle)
      yield { style: participant.stereotypeTextStyle, path: 'participants.' + index + '.stereotypeTextStyle' };
    if (participant.spotStyle?.text) yield { style: participant.spotStyle.text, path: `participants.${index}.spotStyle.text` };
  }
  for (const [index, edge] of (diagram.edges ?? []).entries()) {
    if (edge.style?.text) yield { style: edge.style.text, path: `edges.${index}.style.text` };
    for (const role of ['sourceQualifierTextStyle', 'targetQualifierTextStyle'] as const) {
      if (edge[role]) yield { style: edge[role], path: `edges.${index}.${role}` };
    }
  }
  if (diagram.events) yield* sequenceTextSlots(diagram.events, 'events');
  if (diagram.timeAxisStyle?.text) yield { style: diagram.timeAxisStyle.text, path: 'timeAxisStyle.text' };
  for (const group of ['notes', 'messages', 'constraints', 'highlights'] as const) {
    for (const [index, item] of (diagram[group] ?? []).entries())
      if (item.style?.text) yield { style: item.style.text, path: `${group}.${index}.style.text` };
  }
  for (const [index, track] of (diagram.tracks ?? []).entries()) {
    const path = `tracks.${index}`;
    for (const field of ['style', 'signalStyle', 'initialStyle'] as const)
      if (track[field]?.text) yield { style: track[field].text, path: `${path}.${field}.text` };
    if (track.prelude?.style?.text)
      yield { style: track.prelude.style.text, path: path + '.prelude.style.text' };
    for (const [change, item] of (track.changes ?? []).entries())
      if (item.style?.text) yield { style: item.style.text, path: `${path}.changes.${change}.style.text` };
  }
}

/** Visit typed display slots so opaque data such as JSON Object values
 * cannot be mistaken for registered font references. */
export function* styleFontSlots(diagram: FontStyles): Generator<TextSlot & { field: FontField }> {
  for (const { style, path } of textStyleSlots(diagram)) {
    for (const field of ['font', 'monospacedFont'] as const)
      if (style[field] !== undefined) yield { style, field, path: `${path}.${field}` };
  }
}
