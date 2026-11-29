import type { SequenceDiagram, SequenceEvent } from './model.js';

/** PlantUML Sequence, “Hide unlinked participant”. The visible roster
 * follows authored occurrences, including nested operands and explicitly
 * covered annotation targets. Across notes span the resulting roster.
 * https://plantuml.com/sequence-diagram */
export function visibleSequenceParticipants(diagram: SequenceDiagram): SequenceDiagram['participants'] {
  if (diagram.view?.unlinked !== 'hide') return diagram.participants;
  const linked = new Set<string>();
  const visit = (events: readonly SequenceEvent[]) => {
    for (const event of events) {
      switch (event.type) {
        case 'message':
          for (const end of [event.from, event.to]) if (typeof end === 'string') linked.add(end);
          break;
        case 'activate':
        case 'deactivate':
        case 'destroy':
          linked.add(event.participant);
          break;
        case 'note':
        case 'reference':
          if (event.type === 'reference' || event.position !== 'across')
            for (const id of event.over) linked.add(id);
          break;
        case 'group':
          visit(event.events);
          break;
        case 'fragment':
          for (const operand of event.operands) visit(operand.events);
          break;
      }
    }
  };
  visit(diagram.events);
  return diagram.participants.filter(participant => linked.has(participant.id));
}
