import type { SequenceDiagram, SequenceEvent, SequenceFrameOptions, SequenceHeaderStyle, Style, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { matchingStyleRules } from '../style-matching.js';
import { mergeStyles, withoutActorStyle } from '../style-merge.js';
import { withTextAppearance } from '../text-appearance.js';

type FrameRole = 'frame' | 'reference';
type FrameSubject = Parameters<typeof matchingStyleRules>[1];
const frameTargets = new Set<StyleSelector['target']>([
  'element', 'frame', 'frame-tab', 'frame-header', 'frame-label',
  'reference', 'reference-tab', 'reference-header', 'reference-label', 'operand',
]);

function textAppearance(...styles: (TextStyle | undefined)[]): TextStyle | undefined {
  return styles.reduce<TextStyle | undefined>((current, style) => style ? withTextAppearance(current, style) : current, undefined);
}

/** PlantUML “Style (or CSS like style)”, Current Working Model.
 * Body paint, tab paint and caption rules contribute independently.
 * The measured caption inherits its frame face before the role
 * rule and inline typography apply. An explicit tab paint rule
 * selects an independent tab unless its inline options set inherit.
 * https://plantuml.com/style-evolution */
export function resolveFrameRuleOptions(source: SequenceFrameOptions, rules: readonly StyleRule[], role: FrameRole,
  subject: FrameSubject = {}): SequenceFrameOptions {
  const matches = matchingStyleRules(rules, subject);
  const part = (target: StyleSelector['target'], inheritElement = true) => matches.filter(({ selector }) =>
    selector.target === target || inheritElement && selector.target === 'element');
  const body = mergeStyles([...part(role).map(rule => withoutActorStyle(rule.style)), source.style && withoutActorStyle(source.style)]);
  const tabRole = role === 'reference' ? 'reference-tab' : 'frame-tab';
  const headingRole = role === 'reference' ? 'reference-header' : 'frame-header';
  const labelRole = role === 'reference' ? 'reference-label' : 'frame-label';
  const selectedTabs = part(tabRole);
  const { text: _text, ...paint } = mergeStyles(selectedTabs.map(rule => withoutActorStyle(rule.style))) ?? {};
  const inherits = selectedTabs.some(rule => rule.selector.target === tabRole) || Object.keys(paint).length
    ? source.headerStyle?.inherit ?? false : source.headerStyle?.inherit;
  const headerPaint: SequenceHeaderStyle | undefined = inherits === undefined
    ? source.headerStyle : { ...mergeStyles([paint, source.headerStyle]), inherit: inherits };
  const heading = textAppearance(body?.text, mergeStyles(part(headingRole, false).map(rule => rule.style))?.text,
    source.style?.text, source.headerStyle?.text);
  const labelRule = mergeStyles(part(labelRole, false).map(rule => rule.style))?.text;
  // The outer frame has a single descriptor. Its label rule refines
  // the resolved tab typography, while an inner detail has its own face.
  const label = subject.kind === 'mainframe'
    ? textAppearance(heading, labelRule, source.labelTextStyle)
    : textAppearance(body?.text, labelRule, source.style?.text, source.labelTextStyle);
  return { style: body, headerStyle: heading ? { ...headerPaint, text: heading } : headerPaint, labelTextStyle: label };
}

export function styleSequenceFrames(diagram: SequenceDiagram, rules: readonly StyleRule[]): SequenceDiagram {
  const selected = rules.filter(rule => frameTargets.has(rule.selector.target));
  if (!selected.length) return diagram;

  const operandStyle = (inline: Style | undefined, subject: FrameSubject = {}) =>
    mergeStyles([...matchingStyleRules(selected, subject).filter(({ selector }) =>
      selector.target === 'operand' || selector.target === 'element').map(rule => withoutActorStyle(rule.style)),
    inline && withoutActorStyle(inline)]);
  function project(events: readonly SequenceEvent[]): SequenceEvent[] {
    return events.map(event => {
      if (event.type === 'reference') return { ...event, ...resolveFrameRuleOptions(event, selected, 'reference') };
      if (event.type === 'section') return { ...event, style: operandStyle(event.style, { kind: 'section' }) };
      if (event.type === 'group') {
        const subject = { kind: 'group', notation: event.notation ?? 'interaction-frame' } as const;
        return { ...event, ...resolveFrameRuleOptions(event, selected, 'frame', subject), events: project(event.events) };
      }
      if (event.type === 'fragment') return {
        ...event, ...resolveFrameRuleOptions(event, selected, 'frame', { kind: event.operator, notation: 'interaction-frame' }),
        operands: event.operands.map(operand => ({ ...operand, style: operandStyle(operand.style), events: project(operand.events) })),
      };
      return event;
    });
  }
  return { ...diagram, events: project(diagram.events) };
}
