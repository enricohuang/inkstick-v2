import type { Diagnostic } from './diagnostics.js';
import type { SequenceEventInput, SequenceInput } from './model.js';
import { hasQualifiedLinkRules, lowerLinkStyleSnapshots } from './text-link-style-snapshots.js';
import type { SourceMap } from './text-source.js';

type MessageInput = Extract<SequenceEventInput, { type: 'message' }>;

type SourceMessageRow = { event: MessageInput; path: string };

function* messages(events: readonly SequenceEventInput[], parent = 'events'): Generator<SourceMessageRow> {
  for (const [index, event] of events.entries()) {
    const path = parent + '.' + index;
    if (event.type === 'message') yield { event, path };
    if (event.type === 'group') yield* messages(event.events, path + '.events');
    if (event.type === 'fragment') for (const [operand, branch] of event.operands.entries())
      yield* messages(branch.events, path + '.operands.' + operand + '.events');
  }
}

/** PlantUML Sequence, “Change arrow color”, gives a literal source
 * pen precedence over gradient rules. Record the reset in the model
 * even if a stylesheet declaration appears later in the document.
 * https://plantuml.com/sequence-diagram */
function clearInlineSequenceGradients(rows: readonly SourceMessageRow[], map: SourceMap): void {
  for (const { event, path } of rows) {
    if (event.style?.color === undefined) continue;
    event.style = { ...event.style, strokeGradient: null, headGradient: null };
    const origin = map[path + '.style.color'] ?? map[path];
    if (!origin) continue;
    map[path + '.style.strokeGradient'] = origin;
    map[path + '.style.headGradient'] = origin;
  }
}

export function lowerSequenceMessageStyles(
  input: Pick<SequenceInput, 'styleRules' | 'participants' | 'events'>, map: SourceMap, lines: readonly string[],
): Diagnostic | undefined {
  const rules = input.styleRules;
  if (!rules?.length) return;
  const gradients = rules.some(({ selector, style }) => selector.target === 'message' &&
    (('headGradient' in style && style.headGradient) || ('strokeGradient' in style && style.strokeGradient)));
  if (!gradients && !hasQualifiedLinkRules(rules)) return;
  const rows = [...messages(input.events)];
  if (gradients) clearInlineSequenceGradients(rows, map);
  return lowerLinkStyleSnapshots(rules, rows.map(({ event, path }) => ({ link: event, path })),
    { diagram: 'sequence', target: 'message', ownerIds: input.participants.map(participant => participant.id) }, map, lines);
}
