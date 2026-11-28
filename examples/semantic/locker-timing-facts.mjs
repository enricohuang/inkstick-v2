import { pathToFileURL } from 'node:url';
import { describeNativeTiming } from '@inkstick/core';
import { interaction, interactionRef, lockerInteractionWorkspace } from './locker-interaction.mjs';

export { interaction, interactionRef };
export const temporalElements = ['Sent', 'Elapsed', 'ObservedSpan', 'ResponseWindow'].map(interactionRef);
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });

export function lockerTimingWorkspace() {
  const workspace = lockerInteractionWorkspace();
  const elements = workspace.model.resources[0].elements;
  const find = id => elements.find(element => element.id === id);
  find('ParcelService').properties.packagedElement.push(...refs('Sent', 'Elapsed', 'ObservedSpan', 'Minimum', 'Maximum'));
  find('ParcelService').properties.ownedRule = refs('ResponseWindow');
  find('Pickup').properties.fragment.splice(2, 0, ...refs('CodeChecked'));
  elements.push(
    record('CodeChecked', 'StateInvariant', { covered: refs('Door'), invariant: refs('CodeCondition') }),
    record('CodeCondition', 'Constraint', { specification: refs('CodePredicate') }),
    record('CodePredicate', 'OpaqueExpression', { language: ['plain text'], body: ['code verified'] }),
    record('Sent', 'TimeObservation', { name: ['Request sent'], event: refs('requestSend') }),
    record('Elapsed', 'DurationObservation', { name: ['Request flight'], event: refs('requestSend', 'requestReceive'), firstEvent: [true, false] }),
    record('ObservedSpan', 'Duration', { observation: refs('Elapsed') }),
    record('Minimum', 'Duration', { expr: refs('MinimumValue') }),
    record('Maximum', 'Duration', { expr: refs('MaximumValue') }),
    record('MinimumValue', 'LiteralReal', { value: [{ real: '0.125' }] }),
    record('MaximumValue', 'LiteralReal', { value: [{ real: '2.50e1' }] }),
    record('ResponseWindow', 'DurationConstraint', {
      constrainedElement: refs('requestSend', 'requestReceive'), firstEvent: [false, true],
      specification: refs('ResponseInterval'),
    }),
    record('ResponseInterval', 'DurationInterval', { min: refs('Minimum'), max: refs('Maximum') }),
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = lockerTimingWorkspace();
  const report = describeNativeTiming(workspace, { interaction, temporalElements });
  console.log(JSON.stringify({
    invariants: report.invariants,
    observations: report.observations,
    expressions: report.expressions,
    constraints: report.constraints,
  }, null, 2));
}
