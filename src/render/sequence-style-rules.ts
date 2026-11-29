import type { Participant, SequenceDuration, StrokeStyle, Style, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { matchingStyleRules } from './style-matching.js';
import { mergeStyles } from './style-merge.js';

function strokeFields(style: Style | undefined): StrokeStyle | undefined {
  const { color, line, width, dash, roughness } = style ?? {};
  const fields = { color, line, width, dash, roughness };
  return Object.values(fields).some(value => value !== undefined) ? fields : undefined;
}

export function styleSequenceParticipant(participant: Participant, rules: readonly StyleRule[]):
  { participant: Participant; executionStyle?: Style } {
  const selected = matchingStyleRules(rules, {
    id: participant.id, kind: participant.kind,
    stereotypes: participant.stereotypes?.map(value => typeof value === 'string' ? value : value.name),
  });
  const resolve = (targets: StyleSelector['target'][], inline?: Style) => mergeStyles([
    ...selected.filter(rule => targets.includes(rule.selector.target)).map(rule => rule.style), inline,
  ]);
  // The rule cascade resolves the ordinary, paused and delay strokes in
  // order. Inline participant fields overlay that cascade. The delay
  // row's own stroke overrides apply when painting its interval.
  // PlantUML “Style for Solid Lifeline”, https://plantuml.com/sequence-diagram.
  const lifelineStyle = strokeFields(resolve(['element', 'lifeline'], participant.lifelineStyle));
  const lifelineDelayStyle = strokeFields(resolve(['element', 'lifeline', 'lifeline-delay', 'delay'],
    mergeStyles([participant.lifelineStyle, participant.lifelineDelayStyle])));
  return {
    participant: { ...participant, lifelineStyle, lifelineDelayStyle },
    executionStyle: resolve(['element', 'execution'], participant.executionStyle),
  };
}

export function sequenceDelayCaptionStyle(rules: readonly StyleRule[]): TextStyle | undefined {
  const readable = matchingStyleRules(rules, {}).filter(({ selector }) => selector.target === 'element' || selector.target === 'delay');
  return mergeStyles(readable.map(rule => rule.style))?.text;
}

/** PlantUML “Style (or CSS like style)”, Current Working Model. Apply
 * the shared cascade before measuring a duration column so the chosen
 * face takes up the same space in whole and paginated views.
 * https://plantuml.com/style-evolution */
export function sequenceDurationDefaults(rules: readonly StyleRule[]): SequenceDuration['style'] {
  const selected = matchingStyleRules(rules, {}).filter(({ selector }) =>
    selector.target === 'element' || selector.target === 'duration');
  const style = mergeStyles(selected.map(rule => rule.style));
  if (!style) return;
  const { strokeGradient, padding, margin, ...appearance } = style;
  return appearance;
}
