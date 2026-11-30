import type { DiagramNode } from './model.js';

export const actionTypes = ['send-signal', 'accept-event', 'accept-time-event'] as const;
export type ActionType = typeof actionTypes[number];
// PlantUML Activity, “SDL” and “UML Shape”, document these glyph
// names. The canonical view names only their drawing presentation.
// https://plantuml.com/activity-diagram-beta
export const activityStereotypeShapes = [
  'input', 'output', 'procedure', 'load', 'save', 'continuous', 'task', 'trigger',
  'object', 'object-signal', 'accept-event', 'time-event', 'send-signal',
] as const;
export const activityShapes = [...activityStereotypeShapes, 'octagon', 'icon'] as const;
export type ActivityShape = typeof activityShapes[number];
export type ActivityGlyph = ActivityShape;

/**
 * UML 2.5.1 §§15.4.4.1, 16.3.4.3 and 16.10.4 distinguish object,
 * signal-send and event-acceptance notation. A timed acceptance uses
 * its own glyph but keeps the authored Action and directed edges.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 */
export function activityViewShape(node: Pick<DiagramNode, 'kind' | 'activityShape' | 'actionType' | 'objectNodeNotation'>): ActivityGlyph | undefined {
  if (node.activityShape) return node.activityShape;
  if (node.kind === 'object-node') return node.objectNodeNotation === 'signal' ? 'object-signal' : 'object';
  if (node.kind === 'action') return node.actionType === 'accept-time-event' ? 'time-event' : node.actionType;
}
