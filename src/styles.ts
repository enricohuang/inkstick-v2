import { nodeNotation } from './classifier-symbols.js';
import { descriptionShapeOf } from './description-shapes.js';
import type { Diagram, DiagramEdge, DiagramNode, EdgeStyle, GraphDiagram, SequenceNote, SpotStyle, Style, StyleRule, StyleSelector, TimingNote, TimingTrack, VisibilityIcons } from './model.js';
import { memberEntries, memberMandatory, memberSelectorOwner, visibilitySymbols } from './members.js';
import { orderedDiagramRules } from './render/page-style.js';
import { matchingStyleRules } from './style-matching.js';
import { mergeStyles } from './style-merge.js';
import { recordStyleSelection } from './style-trace.js';
import { nodeStereotypes } from './stereotypes.js';

export type StyleEnvironment = Pick<Diagram, 'type' | 'styleRules' | 'colorScheme'>;
export type StyleSubject = Pick<StyleSelector, 'target' | 'kind' | 'id' | 'notation' | 'descriptionShape' | 'noteShape' | 'spotLabel' | 'visibility' | 'workflowScope'> & {
  readonly stereotype?: string | readonly string[];
  readonly stereotypeOrder?: readonly string[];
  readonly stereotypeLabels?: readonly string[];
  readonly styleClasses?: readonly string[];
  readonly labelPlacement?: 'adjacent' | 'node';
};

const independentTargets = new Set<StyleSelector['target']>([
  'page', 'page-border', 'title', 'header', 'footer', 'caption', 'legend', 'notice',
  'title-frame', 'header-frame', 'footer-frame', 'caption-frame', 'legend-frame', 'notice-frame',
  'node-header', 'node-member', 'node-stereotype', 'participant-stereotype', 'qualifier',
  'visibility-icon',
]);
const paddingTargets = new Set<StyleSelector['target']>(['node','node-header','participant','title','header','footer','caption','legend','notice']);
const marginTargets = new Set<StyleSelector['target']>(['page','participant','title','header','footer','caption','legend','notice']);
const strokeFields = new Set(['color', 'line', 'width', 'dash', 'roughness']);
const fillFields = new Set(['background', 'fill', 'roughness']);

/** PlantUML Style Evolution, “Current Working Model”, describes scoping
 * and cascading rules. Select the color-scheme and diagram scope before
 * matching element roles. A final inline value wins one property at a time.
 * https://plantuml.com/style-evolution */
function matchingSubjectRules(diagram: StyleEnvironment, subject: StyleSubject,
  inheritedTargets: readonly StyleSelector['target'][] = [], inheritElement = true) {
  const targets = new Set([subject.target, ...inheritedTargets]);
  if (inheritElement && !independentTargets.has(subject.target)) targets.add('element');
  const eligible = orderedDiagramRules(diagram).filter(({ selector }) => targets.has(selector.target));
  const stereotype = subject.stereotype;
  const stereotypes = typeof stereotype === 'string' ? [stereotype] : stereotype;
  const matched = matchingStyleRules(eligible, { ...subject, stereotypes });
  recordStyleSelection(diagram, subject, matched);
  return matched;
}

export function resolveStyle(
  diagram: StyleEnvironment, subject: StyleSubject, inline?: Style,
  inheritedTargets: readonly StyleSelector['target'][] = [], inheritElement = true,
): Style | undefined {
  const matched = matchingSubjectRules(diagram, subject, inheritedTargets, inheritElement);
  const style = mergeStyles([...matched.map(rule => rule.style), inline]);
  if (!style) return subject.target === 'divider-frame' && matched.some(rule => rule.selector.target === subject.target) ? {} : undefined;
  if (!paddingTargets.has(subject.target)) delete style.padding;
  if (!marginTargets.has(subject.target)) delete style.margin;
  if (subject.target === 'duration') delete style.strokeGradient;
  // A universal element rule can carry silhouette intent. Shared
  // projection must keep the canonical stroke schemas valid.
  if (subject.target === 'edge' || subject.target === 'message' || subject.target === 'duration') {
    delete style.cornerRadius;
    delete style.cornerCut;
    delete style.shadow;
  }
  if (subject.target !== 'message') Reflect.deleteProperty(style, 'messageLabelAlignment');
  // UML 2.5.1 §18.1.4 keeps this presentation on the Actor symbol.
  // The common element rule must leave unrelated shapes and text alone.
  const actor = subject.target === 'node' && (subject.kind === 'actor' || subject.descriptionShape === 'actor')
    || subject.target === 'participant' && subject.kind === 'actor';
  if (!actor) delete style.actorStyle;
  if (subject.target !== 'node' || subject.kind !== 'component' ||
      subject.descriptionShape !== undefined && subject.descriptionShape !== 'component') delete style.componentStyle;
  if (subject.target !== 'node' || subject.kind !== 'package') {
    delete style.packageStyle;
    delete style.packageFrame;
  }
  if (subject.target !== 'node' || (subject.kind !== 'decision' && subject.kind !== 'merge')) {
    delete style.conditionStyle;
    delete style.mergeStyle;
  }
  if (subject.target === 'divider-frame') delete style.text;
  const restricted = subject.target === 'lifeline' || subject.target === 'lifeline-delay' ? strokeFields :
    subject.target === 'divider-fill' ? fillFields : undefined;
  if (restricted) for (const key of Object.keys(style)) {
    if (!restricted.has(key)) Reflect.deleteProperty(style, key);
  }
  return Object.keys(style).length || subject.target === 'divider-frame' && matched.some(rule => rule.selector.target === subject.target)
    ? style : undefined;
}

/** PlantUML Timing, “Using notes”, attaches a note to a signal occurrence.
 * The CSS note role and its stereotype qualifiers style the callout while
 * leaving the note's track and time available to the layout.
 * https://plantuml.com/timing-diagram#using-notes
 * https://plantuml.com/style-evolution */
export function styleTimingNote(diagram: StyleEnvironment, note: TimingNote): TimingNote {
  const style = resolveStyle(diagram, { target: 'note', stereotype: note.styleClasses,
    stereotypeOrder: note.styleClasses, styleClasses: note.styleClasses }, note.style);
  return style ? { ...note, style } : note;
}

/** PlantUML Sequence, “Changing notes shape [hnote, rnote]”, and Style,
 * “Adding user defined style targets (stereotype)”. The note shape and
 * hidden qualifiers select paint without contributing caption text or
 * altering the covered Lifelines in UML 2.5.1 §17.3.4.1.
 * https://plantuml.com/sequence-diagram
 * https://plantuml.com/style-evolution
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function styleSequenceNote(diagram: StyleEnvironment, note: SequenceNote): SequenceNote {
  const style = resolveStyle(diagram, { target: 'note', noteShape: note.shape ?? 'folded',
    stereotype: note.styleClasses, stereotypeOrder: note.styleClasses, styleClasses: note.styleClasses }, note.style);
  return style ? { ...note, style } : note;
}

export function styleGraphNote(diagram: StyleEnvironment, note: DiagramNode): DiagramNode {
  const style = resolveStyle(diagram, { target: 'note', id: note.id, kind: note.kind, noteShape: note.noteShape ?? 'folded',
    stereotype: nodeStereotypes(note), styleClasses: note.styleClasses }, note.style);
  return style ? { ...note, style } : note;
}

export function styleTimingTrack(diagram: StyleEnvironment, track: TimingTrack): TimingTrack {
  const style = resolveStyle(diagram, { target: 'track', id: track.id, kind: track.mode }, track.style);
  // PlantUML Timing “Applying Colors to specific lines” uses named
  // annotations on signals. The qualifier matches the signal defaults
  // while the separate track role owns its heading.
  // https://plantuml.com/timing-diagram
  const signalStyle = resolveStyle(diagram, {
    target: 'signal', id: track.id, kind: track.mode, stereotype: track.styleClasses,
    stereotypeOrder: track.styleClasses, styleClasses: track.styleClasses,
  }, track.signalStyle);
  return style || signalStyle ? { ...track, style, signalStyle } : track;
}

/** PlantUML Timing, “Messages” and “Constraint”. Timing message and
 * interval captions use the same source typography cascade as other
 * body text. Stroke and endpoint data stay with the stored connection.
 * https://plantuml.com/timing-diagram */
export function styleTimingConnection<T extends { style?: EdgeStyle }>(diagram: StyleEnvironment, target: 'message' | 'edge', event: T): T {
  const text = resolveStyle(diagram, { target, ...(target === 'edge' && { kind: 'constraint' }) }, event.style)?.text;
  return text ? { ...event, style: { ...event.style, text } } : event;
}

/** PlantUML Class “Specific Spot” gives the glyph its own color. Apply
 * the authored mark after matched rule defaults, then the inline mark
 * style. The label selects the displayed mark and carries no UML type.
 * https://plantuml.com/class-diagram#4b62dd14f1d33739 */
export function resolveSpotStyle(diagram: StyleEnvironment, subject: Omit<StyleSubject, 'target'>,
  color: string | undefined, inline?: SpotStyle, label?: string): SpotStyle | undefined {
  const rules = matchingSubjectRules(diagram, { ...subject, target: 'spot', spotLabel: label });
  return mergeStyles([...rules.map(rule => rule.style), color ? { background: color } : undefined, inline]);
}

const visibilityKinds = Object.keys(visibilitySymbols) as (keyof typeof visibilitySymbols)[];

/** A visibility icon is its own paint surface. UML 2.5.1 §7.8.24
 * defines the visibility literals. PlantUML Style Evolution, “Current
 * Working Model”, defines the authoring cascade for presentation roles.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/style-evolution */
export function resolveVisibilityIcons(diagram: StyleEnvironment, subject: Omit<StyleSubject, 'target' | 'visibility'>,
  iconRules: readonly StyleRule[], defaults?: VisibilityIcons, local?: VisibilityIcons, mandatory = false): VisibilityIcons | undefined {
  if (!iconRules.length && !defaults && !local) return;
  const styles: NonNullable<VisibilityIcons['styles']> = { ...defaults?.styles, ...local?.styles };
  for (const visibility of visibilityKinds) {
    const rules = matchingStyleRules(iconRules, { ...subject, visibility });
    recordStyleSelection(diagram, { ...subject, visibility, target: 'visibility-icon' }, rules);
    const paint = mergeStyles([defaults?.styles?.[visibility], ...rules.map(rule => rule.style), local?.styles?.[visibility]]);
    if (paint) styles[visibility] = paint;
  }
  if (mandatory || styles.mandatory) {
    // General icon paints can affect the IE dot. A UML visibility
    // selector continues to match its named visibility glyph alone.
    const rules = matchingStyleRules(iconRules, subject);
    recordStyleSelection(diagram, { ...subject, target: 'visibility-icon' }, rules);
    const paint = mergeStyles([defaults?.styles?.mandatory, ...rules.map(rule => rule.style), local?.styles?.mandatory]);
    if (paint) styles.mandatory = paint;
  }
  return { ...defaults, ...local, ...(Object.keys(styles).length && { styles }) };
}

export function styleRelationshipVisibility(diagram: GraphDiagram, edge: DiagramEdge, iconRules: readonly StyleRule[]): DiagramEdge {
  const caption = edge.labelPresentation;
  if (!caption) return edge;
  const icons = resolveVisibilityIcons(diagram, { id: edge.id, kind: edge.kind }, iconRules, diagram.visibilityIcons, caption.visibilityIcons);
  return icons ? { ...edge, labelPresentation: { ...caption, visibilityIcons: icons } } : edge;
}

export function styleMemberVisibility(diagram: GraphDiagram, node: DiagramNode, iconRules: readonly StyleRule[]): DiagramNode {
  const notation = nodeNotation(node);
  const stereotypes = nodeStereotypes(node);
  const subject = { id: node.id, kind: node.kind, descriptionShape: descriptionShapeOf(node),
    notation: notation === 'classifier-box' || notation === 'object-map' ? notation : undefined,
    stereotype: stereotypes, stereotypeOrder: stereotypes, styleClasses: node.styleClasses } as const;
  const mandatory = memberSelectorOwner(node) && memberEntries(node).some(({ member }) => memberMandatory(member));
  const icons = resolveVisibilityIcons(diagram, subject, iconRules, diagram.visibilityIcons, node.visibilityIcons, mandatory);
  return icons ? { ...node, visibilityIcons: icons } : node;
}
