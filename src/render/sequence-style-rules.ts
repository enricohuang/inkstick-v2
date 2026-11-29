import type { Participant, StrokeStyle, Style, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { matchingStyleRules } from './style-matching.js';
import { mergeStyles } from './style-merge.js';

function strokeFields(style: Style | undefined): StrokeStyle | undefined {
  const { color, line, width, dash, roughness } = style ?? {};
  const fields = { color, line, width, dash, roughness };
  return Object.values(fields).some(value => value !== undefined) ? fields : undefined;
}

export function styleSequenceLifeline(participant: Participant, rules: readonly StyleRule[]): Participant {
  const selected = matchingStyleRules(rules, {
    id: participant.id, kind: participant.kind,
    stereotypes: participant.stereotypes?.map(value => typeof value === 'string' ? value : value.name),
  });
  const strokes = (targets: StyleSelector['target'][], inline?: StrokeStyle) => strokeFields(mergeStyles([
    ...selected.filter(rule => targets.includes(rule.selector.target)).map(rule => rule.style), inline,
  ]));
  // The rule cascade resolves the ordinary, paused and delay strokes in
  // order. Inline participant fields overlay that cascade. The delay
  // row's own stroke overrides apply when painting its interval.
  // PlantUML “Style for Solid Lifeline”, https://plantuml.com/sequence-diagram.
  return { ...participant,
    lifelineStyle: strokes(['element', 'lifeline'], participant.lifelineStyle),
    lifelineDelayStyle: strokes(['element', 'lifeline', 'lifeline-delay', 'delay'],
      mergeStyles([participant.lifelineStyle, participant.lifelineDelayStyle])),
  };
}

export function sequenceDelayCaptionStyle(rules: readonly StyleRule[]): TextStyle | undefined {
  const readable = matchingStyleRules(rules, {}).filter(({ selector }) => selector.target === 'element' || selector.target === 'delay');
  return mergeStyles(readable.map(rule => rule.style))?.text;
}
