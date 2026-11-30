import type { DiagramNode } from './model.js';

export const actionTypes = ['send-signal', 'accept-event', 'accept-time-event'] as const;
export type ActionType = typeof actionTypes[number];
export type ActivityGlyph = 'send-signal' | 'accept-event' | 'time-event' | 'object' | 'object-signal';

/**
 * UML 2.5.1 §§15.4.4.1, 16.3.4.3 and 16.10.4 distinguish object,
 * signal-send and event-acceptance notation. A timed acceptance uses
 * its own glyph but keeps the authored Action and directed edges.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 */
export function activityViewShape(node: Pick<DiagramNode, 'kind' | 'actionType' | 'objectNodeNotation'>): ActivityGlyph | undefined {
  if (node.kind === 'object-node') return node.objectNodeNotation === 'signal' ? 'object-signal' : 'object';
  if (node.kind === 'action') return node.actionType === 'accept-time-event' ? 'time-event' : node.actionType;
}
