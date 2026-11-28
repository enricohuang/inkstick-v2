import { pathToFileURL } from 'node:url';
import { prepareNativeSequenceViewArtifacts, projectNativeSequenceView, renderNativeSequenceView } from '@inkstick/core';
import { interaction, interactionRef, lockerInteractionWorkspace } from './locker-interaction.mjs';

export { interaction, interactionRef };
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });

export function lockerSequenceWorkspace() {
  const workspace = lockerInteractionWorkspace();
  const elements = workspace.model.resources[0].elements;
  const find = id => elements.find(element => element.id === id);
  const nativeOrder = ['requestSend', 'requestReceive', 'Verify', 'Confirm', 'auditSend', 'sensorReceive', 'Help'];
  const operandOrder = ['replySend', 'replyReceive'];
  find('ParcelService').properties.packagedElement.push(...refs('ServiceDesk'));
  find('Pickup').properties.fragment = refs(...nativeOrder);
  elements.push(
    record('Verify', 'BehaviorExecutionSpecification', {
      covered: refs('Door'), start: refs('requestReceive'), finish: refs('replySend'),
    }),
    record('Confirm', 'CombinedFragment', {
      name: ['Valid pickup'], covered: refs('Reader', 'Door'), interactionOperator: ['opt'], operand: refs('ConfirmOperand'),
    }),
    record('ConfirmOperand', 'InteractionOperand', { covered: refs('Reader', 'Door'), fragment: refs(...operandOrder), guard: refs('Guard') }),
    record('Guard', 'InteractionConstraint', { specification: refs('BeforeExpiry') }),
    record('BeforeExpiry', 'OpaqueExpression', { language: ['plain text'], body: ['ticket < expiry'] }),
    record('Help', 'InteractionUse', { name: ['Service intake'], covered: refs('Door'), refersTo: refs('ServiceDesk') }),
    record('ServiceDesk', 'Interaction', { name: ['Escalate a pickup'] }),
  );
  const occurrence = (ref, parent) => ({ id: 'view-' + ref, element: interactionRef(ref),
    ...(parent ? { parent: 'view-' + parent } : {}) });
  workspace.views.push({
    id: 'pickup', kind: 'sequence',
    occurrences: [
      occurrence('Pickup'),
      ...['Reader', 'Door', 'request', 'requestSend', 'requestReceive', 'Verify', 'Confirm',
        'audit', 'auditSend', 'sensor', 'sensorReceive', 'Help'].map(ref => occurrence(ref, 'Pickup')),
      occurrence('ConfirmOperand', 'Confirm'),
      ...['reply', 'replySend', 'replyReceive'].map(ref => occurrence(ref, 'ConfirmOperand')),
    ],
    interactionView: {
      version: 1,
      lifelineOrder: ['Reader', 'Door'].map(interactionRef),
      linearizations: [
        { scope: interaction, fragments: nativeOrder.map(interactionRef) },
        { scope: interactionRef('ConfirmOperand'), fragments: operandOrder.map(interactionRef) },
      ],
    },
  });
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = lockerSequenceWorkspace();
  const options = { interaction, seed: 37,
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick' };
  if (process.argv.includes('--svg')) {
    process.stdout.write((await renderNativeSequenceView(workspace, 'pickup', options)).image.svg);
  } else {
    const result = process.argv.includes('--workspace') ? workspace
      : process.argv.includes('--bundle') ? await prepareNativeSequenceViewArtifacts(workspace, 'pickup', options)
        : projectNativeSequenceView(workspace, 'pickup', options);
    console.log(JSON.stringify(result, null, 2));
  }
}
