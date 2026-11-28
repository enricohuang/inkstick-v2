import { pathToFileURL } from 'node:url';
import { describeNativeInteraction } from '@inkstick/core';

const resource = 'urn:example:locker-interaction';
export const interactionRef = ref => ({ resource, ref });
export const interaction = interactionRef('Pickup');
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const occurrence = (id, lifeline, message) =>
  record(id, 'MessageOccurrenceSpecification', { covered: refs(lifeline), message: refs(message) });
const message = (id, name, send, receive, properties = {}) => record(id, 'Message', {
  name: [name], ...(send && { sendEvent: refs(send) }),
  ...(receive && { receiveEvent: refs(receive) }), ...properties,
});

export function lockerInteractionWorkspace() {
  const elements = [
    record('ParcelService', 'Package', { name: ['Parcel service'], packagedElement: refs('Pickup') }),
    record('Pickup', 'Interaction', {
      name: ['Parcel pickup'], lifeline: refs('Reader', 'Door'),
      fragment: refs('requestSend', 'requestReceive', 'replySend', 'replyReceive', 'auditSend', 'sensorReceive'),
      message: refs('request', 'reply', 'audit', 'sensor'), generalOrdering: refs('auditBeforeSensor'),
    }),
    record('Reader', 'Lifeline', { name: ['Code reader'] }),
    record('Door', 'Lifeline', { name: ['Door controller'] }),
    occurrence('requestSend', 'Reader', 'request'),
    occurrence('requestReceive', 'Door', 'request'),
    occurrence('replySend', 'Door', 'reply'),
    occurrence('replyReceive', 'Reader', 'reply'),
    occurrence('auditSend', 'Reader', 'audit'),
    occurrence('sensorReceive', 'Door', 'sensor'),
    message('request', 'unlock', 'requestSend', 'requestReceive', { argument: refs('code') }),
    message('reply', 'accepted', 'replySend', 'replyReceive', { messageSort: ['reply'] }),
    message('audit', 'record pickup', 'auditSend', undefined, { messageSort: ['asynchCall'] }),
    message('sensor', 'door opened', undefined, 'sensorReceive', { messageSort: ['asynchSignal'] }),
    record('code', 'LiteralString', { value: ['code 0042'] }),
    record('auditBeforeSensor', 'GeneralOrdering', { before: refs('auditSend'), after: refs('sensorReceive') }),
  ];
  const model = { format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{ uri: resource, elements }] };
  return { format: 'inkstick.uml-workspace', version: 1, model, views: [] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = lockerInteractionWorkspace();
  const facts = describeNativeInteraction(workspace, { interaction });
  console.log(JSON.stringify({
    interaction: facts.interaction,
    messages: facts.messages,
    orderFacts: facts.orderFacts,
  }, null, 2));
}
