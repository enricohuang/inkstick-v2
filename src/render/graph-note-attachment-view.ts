import type { DiagramEdge, DiagramNode } from '../model.js';
import { graphViewEdgeHidden, type GraphView } from '../graph-view.js';
import { activityViewShape } from '../activity-shapes.js';
import { externalWorkflowNote } from '../workflow-swimlanes.js';
import { resolveStyle } from '../styles.js';
import { nodeStereotypes } from '../stereotypes.js';
import { selectedMember } from '../members.js';
import { classifierView, memberEntryVisible } from './classifier-view.js';

const ownerId = (endpoint: string) => endpoint.split('.', 1)[0]!;
const pairKey = (from: string, to: string) => from < to ? from + '\0' + to : to + '\0' + from;

/** A leader is a view of the Comment attachment. Keep it in the drawing
 * projection so structural, executable and canonical data stay stable.
 * UML 2.5.1 §§7.2.4 and 7.8.2.5 allow the attachment even when its
 * dashed leader is suppressed.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function graphNoteAttachmentView(view: GraphView): GraphView {
  const { maskedFrames } = view;
  const model = view.diagram;
  const diagram = model.styleRules?.some(rule => rule.selector.target === 'note') ? {
    ...model, nodes: model.nodes.map(node => {
      if (node.kind !== 'note') return node;
      const style = resolveStyle(model, {
        target: 'note', kind: 'note', id: node.id,
        stereotype: node.styleClasses?.slice(0, 1) ?? nodeStereotypes(node),
        styleClasses: node.styleClasses,
      }, node.style);
      return style ? { ...node, style } : node;
    }),
  } : model;
  const candidates = diagram.nodes.filter(node => node.attachment);
  if (!candidates.length) return diagram === model ? view : { ...view, diagram };
  const hidden = new Set(view.hidden);
  const removed = new Set<string>();
  const byId = new Map(diagram.nodes.map(node => [node.id, node]));
  const endpointExists = (ref: string, target: DiagramNode) =>
    ref === target.id || target.ports.some(port => ref === target.id + '.' + port.id);
  const relationshipIds = new Map(diagram.edges.flatMap(edge => edge.id ? [[edge.id, edge] as const] : []));
  for (const note of candidates) {
    for (let attachment = note.attachment; attachment;) {
      if ('edge' in attachment) {
        const relationship = relationshipIds.get(attachment.edge);
        if (!relationship) removed.add(note.id);
        else if (graphViewEdgeHidden(relationship, view) || relationship.style?.hidden) hidden.add(note.id);
        break;
      }
      const endpoint = attachment.of, owner = ownerId(endpoint), target = byId.get(owner);
      if (!target || !endpointExists(endpoint, target)) {
        removed.add(note.id);
        break;
      }
      if (hidden.has(endpoint) || hidden.has(owner) || maskedFrames.has(owner)) hidden.add(note.id);
      if (attachment.member !== undefined && !hidden.has(note.id)) {
        const entry = selectedMember(target, attachment.member);
        const compartments = diagram.viewRules && classifierView(target, diagram.viewRules, view.unlinkedAtRule);
        if (!entry || !memberEntryVisible(target, entry, compartments)) {
          removed.add(note.id);
          break;
        }
      }
      attachment = target.attachment;
    }
  }

  const visibleNode = (node: DiagramNode) => !removed.has(node.id);
  const edges = removed.size
    ? diagram.edges.filter(edge => !removed.has(ownerId(edge.from)) && !removed.has(ownerId(edge.to)))
    : [...diagram.edges];
  const usedIds = new Set(edges.flatMap(edge => edge.id ? [edge.id] : []));
  const explicit = new Set(edges.filter(edge => edge.kind === 'annotation').map(edge => pairKey(edge.from, edge.to)));
  const noteAttachmentEdges = new Set<string>();
  const localNoteCallouts = new Map<string, string>();
  const decorated = new Set(diagram.nodes.flatMap(node => node.parent ? [node.parent] : []));
  for (const node of diagram.nodes) if (node.container || node.templateParameters?.length || node.ports.length ||
    node.kind === 'region' || node.kind === 'swimlane') decorated.add(node.id);
  for (const edge of edges) {
    if (edge.sourceQualifiers?.length || edge.sourceQualifierLabel !== undefined) decorated.add(edge.from);
    if (edge.targetQualifiers?.length || edge.targetQualifierLabel !== undefined) decorated.add(edge.to);
  }
  for (const note of candidates) {
    const attachment = note.attachment!;
    if (!('of' in attachment)) continue;
    const { of, floating, member } = attachment;
    if (floating || !visibleNode(note)) continue;
    const owner = byId.get(of);
    // Keep the long wedge in the reserved side gap for an ordinary
    // body. A timer needs a routed leader around its separate caption.
    // Detailed receptions use their measured route.
    if (member === undefined && note.noteShape === 'callout' && owner && owner.parent === note.parent &&
        !decorated.has(of) && !externalWorkflowNote(diagram, note) && activityViewShape(owner) !== 'time-event') {
      localNoteCallouts.set(note.id, of);
      continue;
    }
    if (member === undefined && explicit.has(pairKey(note.id, of))) continue;
    let id = '__attachment_' + note.id;
    for (let suffix = 1; usedIds.has(id); suffix++) id = '__attachment_' + note.id + '_' + suffix;
    usedIds.add(id);
    noteAttachmentEdges.add(id);
    const style: DiagramEdge["style"] = note.style?.color === undefined ? undefined : { color: note.style.color };
    edges.push({ id, from: note.id, to: of, kind: 'annotation', ...(style && { style }) });
  }
  return { ...view, hidden, noteAttachmentEdges, localNoteCallouts, diagram: {
    ...diagram, nodes: removed.size ? diagram.nodes.filter(visibleNode) : diagram.nodes, edges,
  } };
}
