import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileNativeUmlText, projectNativeSequenceView, reconcileNativeUmlText, SemanticDataError, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { lockerClassSource, lockerClassTextOptions } from '../examples/semantic/locker-native-text.mjs';
import { parcelSequenceSource, parcelSequenceTextOptions } from '../examples/semantic/parcel-native-sequence.mjs';
import { parcelTextReconciliation } from '../examples/semantic/parcel-text-reconciliation.mjs';

const alias = (result, name) => result.aliases.find(row => row.alias === name).element;
const refusal = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('text reconciliation reuses the explicit Message and both separate MessageEnd identities', () => {
  const { base, result, interaction } = parcelTextReconciliation();
  const message = projectNativeSequenceView(result.workspace, 'intake', { interaction }).messages[0].native;
  assert.equal(message.name, 'Register tagged parcel');
  assert.deepEqual(message.element, alias(base, 'Interaction::request'));
  assert.deepEqual(message.sendEvent, alias(base, 'Interaction::send_request'));
  assert.deepEqual(message.receiveEvent, alias(base, 'Interaction::receive_request'));
  assert.deepEqual(result.workspace.views[0].interactionView.linearizations,
    base.workspace.views[0].interactionView.linearizations);
});

test('renaming only the Message is refused and leaves its baseline snapshot intact', () => {
  const { base, revision, options } = parcelTextReconciliation();
  const before = serializeUmlWorkspaceJson(base.workspace);
  assert.throws(() => reconcileNativeUmlText(revision, base, { ...options, bindings: options.bindings.slice(0, 1) }),
    refusal('native-authoring-reconciliation-conflict'));
  assert.equal(serializeUmlWorkspaceJson(base.workspace), before);
});

test('Class text renames preserve qualified member ids and unrelated view order', () => {
  const base = compileNativeUmlText(lockerClassSource, lockerClassTextOptions);
  const input = lockerClassSource.replaceAll(/\bLocker\b/g, 'CollectionBox');
  const revised = reconcileNativeUmlText(input, base, { ...lockerClassTextOptions,
    bindings: [{ alias: 'Pickup::CollectionBox', previous: 'Pickup::Locker' }] });
  assert.deepEqual(alias(revised, 'Pickup::CollectionBox::capacity'), alias(base, 'Pickup::Locker::capacity'));
  assert.deepEqual(alias(revised, 'Pickup::Issues'), alias(base, 'Pickup::Issues'));
  assert.equal(revised.workspace.views[0].id, 'lockers');
});

test('text may explicitly delete a message and its generated ends', () => {
  const base = compileNativeUmlText(parcelSequenceSource, parcelSequenceTextOptions);
  const input = parcelSequenceSource.replace('Registry --> Scanner : "Return receipt" as receipt\n', '');
  const removed = ['Interaction::receipt', 'Interaction::registered::operand_1::send_receipt',
    'Interaction::registered::operand_1::receive_receipt'];
  const updated = reconcileNativeUmlText(input, base, { ...parcelSequenceTextOptions, remove: removed });
  assert.deepEqual(updated.reconciliation.removed, removed.map(name => alias(base, name)));
});

test('text reconciliation spends one bounded scanner and native reconciliation allowance', () => {
  const { base, revision, result, options } = parcelTextReconciliation();
  const exact = result.work.usedAuthoringSteps;
  assert.deepEqual(reconcileNativeUmlText(revision, base, { ...options, maxAuthoringSteps: exact }).workspace, result.workspace);
  assert.throws(() => reconcileNativeUmlText(revision, base, { ...options, maxAuthoringSteps: exact - 1 }),
    refusal('native-authoring-budget'));
});
