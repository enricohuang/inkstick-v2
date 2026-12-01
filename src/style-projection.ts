import { nodeNotation } from './classifier-symbols.js';
import { classifierSpot } from './classifier-notations.js';
import { descriptionShapeOf } from './description-shapes.js';
import type { Diagram, DiagramNode, GraphDiagram, SequenceDiagram, SequenceEvent, Style, TextStyle } from './model.js';
import { resolveDocumentText } from './render/document-style.js';
import { orderedDiagramRules } from './render/page-style.js';
import { outgoingLabelStyle } from './render/outgoing-labels.js';
import { sequenceDividerDefaults, styleSequenceDivider } from './render/sequence-divider.js';
import { sequenceDelayCaptionStyle, styleSequenceParticipant } from './render/sequence-style-rules.js';
import { nodeStereotypes } from './stereotypes.js';
import { mergeStyles } from './style-merge.js';
import { workflowBoundaryScope } from './workflow-swimlanes.js';
import { resolveSpotStyle, resolveStyle, styleGraphNote, styleMemberVisibility, styleRelationshipVisibility, styleSequenceNote, styleTimingConnection, styleTimingNote, styleTimingTrack, type StyleSubject } from './styles.js';

function subjectFor(diagram: GraphDiagram, node: DiagramNode): Omit<StyleSubject, 'target'> {
  const notation = nodeNotation(node);
  const labels = nodeStereotypes(node);
  return { id: node.id, kind: node.kind, notation: notation === 'classifier-box' || notation === 'object-map' ? notation : undefined,
    descriptionShape: descriptionShapeOf(node), stereotype: labels, stereotypeOrder: labels,
    workflowScope: workflowBoundaryScope(diagram, node) };
}

function textPart(diagram: GraphDiagram, target: 'node-header' | 'node-member' | 'node-stereotype',
  subject: Omit<StyleSubject, 'target'>, body: Style | undefined, inline: Style | undefined, specific: TextStyle | undefined) {
  const part = resolveStyle(diagram, { target, ...subject })?.text;
  return mergeStyles([body, part && { text: part }, inline, specific && { text: specific }])?.text;
}

function graphStyles(diagram: GraphDiagram, rules: ReturnType<typeof orderedDiagramRules>) {
  const spotRules = rules.some(({ selector }) => selector.target === 'spot');
  const iconRules = rules.filter(({ selector }) => selector.target === 'visibility-icon');
  const nodes = diagram.nodes.map(node => {
    const subject = subjectFor(diagram, node);
    const style = node.kind === 'note' ? styleGraphNote(diagram, node).style : resolveStyle(diagram, { target: 'node', ...subject }, node.style);
    const ports = node.ports.map(port => {
      const style = resolveStyle(diagram, { target: 'port', id: port.id, kind: 'port', stereotype: nodeStereotypes(port) }, port.style);
      return style ? { ...port, style } : port;
    });
    const spot = spotRules && classifierSpot(node);
    const spotStyle = spot ? resolveSpotStyle(diagram, subject, node.spot?.color, node.spotStyle, spot.label) : node.spotStyle;
    return { ...styleMemberVisibility(diagram, node, iconRules), style, ports, ...(spotStyle && { spotStyle }),
      ...(node.outgoingLabel && { outgoingLabelStyle: outgoingLabelStyle(diagram, node) }),
      headerTextStyle: textPart(diagram, 'node-header', subject, style, node.style, node.headerTextStyle),
      memberTextStyle: textPart(diagram, 'node-member', subject, style, node.style, node.memberTextStyle),
      stereotypeTextStyle: textPart(diagram, 'node-stereotype', subject, style, node.style, node.stereotypeTextStyle),
    };
  });
  const edges = diagram.edges.map(edge => {
    const style = resolveStyle(diagram, { target: 'edge', id: edge.id, kind: edge.kind,
      labelPlacement: edge.labelPlacement, styleClasses: edge.styleClasses,
      stereotype: edge.styleClasses, stereotypeOrder: edge.styleClasses }, edge.style);
    const decorated = styleRelationshipVisibility(diagram, edge, iconRules);
    if (!style) return decorated;
    const { background, fill, minimumWidth, ...stroke } = style;
    return { ...decorated, style: stroke };
  });
  return { nodes, edges };
}

function interactionStyles(diagram: SequenceDiagram, rules: ReturnType<typeof orderedDiagramRules>) {
  const spotEnvironment = rules.some(({ selector }) => selector.target === 'spot') ? diagram : undefined;
  const participants = diagram.participants.map(participant => styleSequenceParticipant(participant, rules, spotEnvironment));
  const executions = new Map(participants.map(({ participant, executionStyle }) => [participant.id, executionStyle]));
  const dividers = sequenceDividerDefaults(rules);
  const delay = sequenceDelayCaptionStyle(rules);
  function events(items: readonly SequenceEvent[]): SequenceEvent[] {
    return items.map(event => {
      if (event.type === 'message') {
        const style = resolveStyle(diagram, { target: 'message', id: event.id, kind: event.kind,
          styleClasses: event.styleClasses, stereotype: event.styleClasses, stereotypeOrder: event.styleClasses }, event.style);
        if (!style) return event;
        const { background, fill, minimumWidth, ...stroke } = style;
        return { ...event, style: stroke };
      }
      if (event.type === 'duration') return { ...event, style: resolveStyle(diagram, { target: 'duration' }, event.style) };
      if (event.type === 'note') return styleSequenceNote(diagram, event);
      if (event.type === 'divider') return styleSequenceDivider(event, dividers);
      if (event.type === 'activate') return { ...event, style: mergeStyles([executions.get(event.participant), event.style]) };
      if (event.type === 'delay' && delay) return { ...event, style: mergeStyles([{ text: delay }, event.style]) };
      if (event.type === 'group') return { ...event, events: events(event.events) };
      if (event.type === 'fragment') return { ...event, operands: event.operands.map(row => ({ ...row, events: events(row.events) })) };
      return event;
    });
  }
  return { participants: participants.map(row => row.participant), events: events(diagram.events) };
}

/** Resolve authored presentation on a new canonical model. Keep source
 * rules available for inspection and preserve semantic identities. */
export function applyStyleRules<T extends Diagram>(diagram: T): T {
  const rules = orderedDiagramRules(diagram);
  if (!rules.length && !('nodes' in diagram && (diagram.visibilityIcons || diagram.nodes.some(node => node.visibilityIcons)))) return diagram;
  const authored = diagram.pageStyle;
  const page = resolveStyle(diagram, { target: 'page' }, authored
    && { background: authored.background, margin: authored.margin });
  const border = resolveStyle(diagram, { target: 'page-border' }, authored?.border, [], false);
  const title = diagram.title ? resolveDocumentText(rules, 'title', {
    text: diagram.title, alignment: diagram.titleAlignment ?? 'center', style: diagram.titleStyle, frameStyle: diagram.titleFrameStyle,
  }) : undefined;
  const common = {
    ...diagram,
    ...(page || border ? { pageStyle: { background: page?.background, margin: page?.margin, border } } : {}),
    ...(title ? { titleStyle: title.style, titleFrameStyle: title.frameStyle } : {}),
    ...(diagram.header ? { header: resolveDocumentText(rules, 'header', diagram.header) } : {}),
    ...(diagram.footer ? { footer: resolveDocumentText(rules, 'footer', diagram.footer) } : {}),
    ...(diagram.caption ? { caption: resolveDocumentText(rules, 'caption', diagram.caption) } : {}),
    ...(diagram.legend ? { legend: resolveDocumentText(rules, 'legend', diagram.legend) } : {}),
    ...(diagram.notices ? { notices: diagram.notices.map((notice, index) =>
      resolveDocumentText(rules, 'notice', notice, 'notice-' + index)!) } : {}),
  };
  if ('nodes' in diagram) return { ...common, ...graphStyles(diagram, rules) } as T;
  if (diagram.type === 'sequence') return { ...common, ...interactionStyles(diagram, rules) } as T;
  return { ...common, notes: diagram.notes.map(note => styleTimingNote(diagram, note)),
    tracks: diagram.tracks.map(track => styleTimingTrack(diagram, track)),
    messages: diagram.messages.map(event => styleTimingConnection(diagram, 'message', event)),
    constraints: diagram.constraints.map(event => styleTimingConnection(diagram, 'edge', event)) } as T;
}
