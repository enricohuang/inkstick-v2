import { withSourceContext, type Diagnostic } from './diagnostics.js';
import type { SequenceEventInput, SequenceInput, StyleRule, StyleSelector } from './model.js';
import { matchingStyleRules, styleSpecificity } from './style-matching.js';
import { mergeStyles } from './style-merge.js';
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
function clearScalarGradientInheritance(rules: StyleRule[], rows: readonly SourceMessageRow[],
  map: SourceMap): void {
  const resets = { strokeGradient: null, headGradient: null };
  function mark(path: string) {
    const origin = map[path + '.style.color'] ?? map[path];
    if (!origin) return;
    map[path + '.style.strokeGradient'] = origin;
    map[path + '.style.headGradient'] = origin;
  }
  for (const [index, rule] of rules.entries()) {
    const { selector, style } = rule;
    if ((selector.target === 'edge' || selector.target === 'message') && 'color' in style && style.color !== undefined &&
        !('headGradient' in style && style.headGradient) && !('strokeGradient' in style && style.strokeGradient)) {
      rule.style = { ...style, ...resets };
      mark('styleRules.' + index);
    }
  }
  for (const { event, path } of rows) if (event.style?.color !== undefined) {
    event.style = { ...event.style, ...resets };
    mark(path);
  }
}

/** PlantUML “Style (or CSS like style)”, “Adding user defined style
 * targets (stereotype)”. Its source reader captures qualified paint at
 * the message's row. Freeze the matching declarations as an ordinary
 * ID rule and exclude that message from the reusable qualified rules.
 * This keeps canonical JSON and builders free to use dynamic selection.
 * https://plantuml.com/style-evolution */
export function lowerSequenceMessageStyles(
  input: Pick<SequenceInput, 'styleRules' | 'participants' | 'events'>, map: SourceMap, lines: readonly string[],
): Diagnostic | undefined {
  const rules = input.styleRules;
  if (!rules?.length) return;
  const selectors: StyleSelector[] = rules.filter(({ selector }) =>
    selector.target === 'edge' || selector.target === 'message' || selector.target === 'element').map(rule => rule.selector);
  const classRules = selectors.some(selector => selector.stereotype !== undefined || selector.styleClass !== undefined);
  const gradients = rules.some(({ selector, style }) => selector.target === 'message' &&
    (('headGradient' in style && style.headGradient) || ('strokeGradient' in style && style.strokeGradient)));
  if (!classRules && !gradients) return;
  const rows = [...messages(input.events)];
  if (gradients) clearScalarGradientInheritance(rules, rows, map);
  if (!classRules) return;
  const withClasses = rows.filter(({ event }) => event.styleClasses?.length);
  if (!withClasses.length) return;

  for (const selector of selectors) {
    if (selector.stereotype === undefined) continue;
    selector.stereotypeCase = 'insensitive';
    selector.styleClass = selector.stereotype.toLowerCase();
  }
  const qualified = rules.flatMap((rule, index) => {
    const selector = rule.selector;
    return (selector.target === 'element' || selector.target === 'message') &&
      (selector.stereotype !== undefined || selector.styleClass !== undefined)
      ? [{ rule, location: map['styleRules.' + index] }] : [];
  });
  if (!qualified.length) return;

  const occupied = new Set([
    ...input.participants.map(item => item.id),
    ...rows.map(item => item.event.id),
    ...rules.map(({ selector }) => 'id' in selector ? selector.id : undefined),
  ]);
  let ordinal = 0;
  const assignId = () => {
    let id: string;
    do id = '_link_style_' + ++ordinal;
    while (occupied.has(id));
    occupied.add(id);
    return id;
  };
  const captured: StyleRule[] = [];
  const chosen: string[] = [];
  const eligible = qualified
    .filter(({ rule }) => !rule.selector.diagram || rule.selector.diagram === 'sequence')
    .sort((a, b) => styleSpecificity(a.rule.selector) - styleSpecificity(b.rule.selector));
  for (const { event, path } of withClasses) {
    const origin = map[path] ?? { line: 1, column: 1 };
    event.id ??= assignId();
    map[path + '.id'] ??= origin;
    chosen.push(event.id);
    const available = eligible.filter(entry => (entry.location?.line ?? 1) <= origin.line).map(entry => entry.rule);
    const selected = matchingStyleRules(available, { id: event.id, kind: event.kind ?? 'sync',
      stereotypes: event.styleClasses, styleClasses: event.styleClasses });
    const style = mergeStyles(selected.map(rule => rule.style));
    if (style) {
      map['styleRules.' + (rules.length + captured.length)] = origin;
      captured.push({ selector: { target: 'message', id: event.id }, style });
    }
  }
  if (rules.length + captured.length > 4000) return withSourceContext({
    severity: 'error', code: 'text-unsupported', path: 'styleRules', location: map[withClasses[0]!.path] ?? { line: 1, column: 1 },
    message: 'Captured link styles exceed the 4000-rule limit.',
    hint: 'Reduce link style rules or split the diagram into separate documents.',
  }, lines);
  for (const { rule } of qualified)
    rule.selector.excludeIds = [...new Set([...(rule.selector.excludeIds ?? []), ...chosen])];
  rules.push(...captured);
}
