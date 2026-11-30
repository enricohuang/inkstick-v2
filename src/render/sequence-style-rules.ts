import type { Participant, SequenceDiagram, SequenceDuration, SequenceEvent, StrokeStyle, Style, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { matchingStyleRules } from '../style-matching.js';
import { mergeStyles, withoutActorStyle } from '../style-merge.js';
import { withTextAppearance } from '../text-appearance.js';
import { nodeStereotypes } from '../stereotypes.js';
import { resolveSpotStyle, type StyleEnvironment } from '../styles.js';

function strokeFields(style: Style | undefined): StrokeStyle | undefined {
  const { color, line, width, dash, roughness } = style ?? {};
  const fields = { color, line, width, dash, roughness };
  return Object.values(fields).some(value => value !== undefined) ? fields : undefined;
}

export function styleSequenceParticipant(participant: Participant, rules: readonly StyleRule[], spotEnvironment?: StyleEnvironment):
  { participant: Participant; executionStyle?: Style } {
  const selected = matchingStyleRules(rules, {
    id: participant.id, kind: participant.kind,
    stereotypes: participant.stereotypes?.map(value => typeof value === 'string' ? value : value.name),
  });
  const resolve = (targets: StyleSelector['target'][], inline?: Style, actor = false) => mergeStyles([
    ...selected.filter(rule => targets.includes(rule.selector.target)).map(rule => rule.style), inline,
  ].map(candidate => candidate && !actor ? withoutActorStyle(candidate) : candidate));
  const style = resolve(['element', 'participant'], participant.style, participant.kind === 'actor');
  const stereotypeRule = resolve(['participant-stereotype'])?.text;
  // The stereotype role inherits the heading face. Its rules apply
  // before authored participant typography and its own inline override.
  // PlantUML Style, “Adding user defined style targets (stereotype)”.
  // https://plantuml.com/style-evolution
  const stereotypeTextStyle = [style?.text, stereotypeRule, participant.style?.text, participant.stereotypeTextStyle]
    .reduce<TextStyle | undefined>((current, next) => next ? withTextAppearance(current, next) : current, undefined);
  // The rule cascade resolves the ordinary, paused and delay strokes in
  // order. Inline participant fields overlay that cascade. The delay
  // row's own stroke overrides apply when painting its interval.
  // PlantUML “Style for Solid Lifeline”, https://plantuml.com/sequence-diagram.
  const lifelineStyle = strokeFields(resolve(['element', 'lifeline'], participant.lifelineStyle));
  const lifelineDelayStyle = strokeFields(resolve(['element', 'lifeline', 'lifeline-delay', 'delay'],
    mergeStyles([participant.lifelineStyle, participant.lifelineDelayStyle])));
  const { spot, spotStyle: inlineSpotStyle, id, kind } = participant;
  const labels = spot && spotEnvironment ? nodeStereotypes(participant) : undefined;
  const spotStyle = labels && spot && spotEnvironment
    ? resolveSpotStyle(spotEnvironment, { id, kind, stereotype: labels, stereotypeOrder: labels }, spot.color, inlineSpotStyle, spot.label)
    : inlineSpotStyle;
  return {
    participant: { ...participant, style, stereotypeTextStyle, lifelineStyle, lifelineDelayStyle, ...(spotStyle && { spotStyle }) },
    executionStyle: resolve(['element', 'execution'], participant.executionStyle),
  };
}

/** PlantUML “Style (or CSS like style)”, Current Working Model. Resolve
 * message rules once before measuring captions or indexing lifecycle rows.
 * Interchange retains the authoring model independently of this drawing.
 * https://plantuml.com/style-evolution */
export function styleSequenceMessages(diagram: SequenceDiagram, rules: readonly StyleRule[]): SequenceDiagram {
  const messageRules = rules.filter(rule => rule.selector.target === 'message' || rule.selector.target === 'element');
  if (!messageRules.length) return diagram;
  function project(events: readonly SequenceEvent[]): SequenceEvent[] {
    return events.map(event => {
      if (event.type === 'message') {
        // Source stylesheet label selectors can address presentation
        // classes. No UML stereotype application is added to the message.
        const source = matchingStyleRules(messageRules, {
          id: event.id, kind: event.kind, styleClasses: event.styleClasses, stereotypes: event.styleClasses,
        });
        const style = mergeStyles([...source.map(rule => withoutActorStyle(rule.style)), event.style]);
        if (source.length && style) return { ...event, style };
      }
      if (event.type === 'group') return { ...event, events: project(event.events) };
      if (event.type === 'fragment') return { ...event, operands: event.operands.map(operand => ({ ...operand, events: project(operand.events) })) };
      return event;
    });
  }
  return { ...diagram, events: project(diagram.events) };
}

/** PlantUML “Style (or CSS like style)”, Current Working Model.
 * The participant box is its own style subject. Its member IDs and
 * caption belong to the group layout and supply no selector identity.
 * https://plantuml.com/style-evolution */
export function sequenceBoxDefaults(rules: readonly StyleRule[]): Style | undefined {
  const selected = matchingStyleRules(rules, {}).filter(({ selector }) => selector.target === 'box' || selector.target === 'element');
  return mergeStyles(selected.map(rule => withoutActorStyle(rule.style)));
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
  const style = mergeStyles(selected.map(rule => withoutActorStyle(rule.style)));
  if (!style) return;
  const { strokeGradient, padding, margin, ...appearance } = style;
  return appearance;
}
