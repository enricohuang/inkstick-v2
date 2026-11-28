import assert from 'node:assert/strict';
import test from 'node:test';
import { describeNativeInteraction, NativeInteractionViewIndex, SemanticDataError } from '@inkstick/core';
import { interaction, interactionRef, lockerInteractionWorkspace } from '../examples/semantic/locker-interaction.mjs';

const describe = (workspace = lockerInteractionWorkspace(), options = {}) =>
  describeNativeInteraction(workspace, { interaction, ...options });
const element = (workspace, ref) => workspace.model.resources[0].elements.find(item => item.id === ref);
const diagnostic = (code, category = 'invalid-model') => error => error instanceof SemanticDataError &&
  error.diagnostics.some(entry => entry.code === code && entry.category === category && entry.hint && entry.path);

test('native Interaction preserves qualified message ends and passive argument identities', () => {
  const workspace = lockerInteractionWorkspace();
  const facts = describe(workspace);
  const messages = Object.fromEntries(facts.messages.map(message => [message.element.ref, message]));
  assert.deepEqual(messages.request.arguments, [
    { element: interactionRef('code'), metaclass: 'LiteralString', caption: '"code 0042"' },
  ]);
  assert.equal(messages.request.sort, 'synchCall');
  assert.deepEqual(messages.request.sendEvent, interactionRef('requestSend'));
  assert.deepEqual(messages.request.receiveEvent, interactionRef('requestReceive'));
  assert.deepEqual(messages.reply.sender, interactionRef('Door'));
  assert.deepEqual(messages.reply.receiver, interactionRef('Reader'));
  assert.equal(messages.audit.kind, 'lost');
  assert.equal(messages.audit.receiveEvent, undefined);
  assert.equal(messages.sensor.kind, 'found');
  assert.equal(messages.sensor.sendEvent, undefined);
  assert.equal(element(workspace, 'request').properties.messageSort, undefined);
  assert.ok(Object.isFrozen(facts.messages));
});

test('canonical scopes stay ordered while selected GeneralOrdering keeps its own basis', () => {
  const facts = describe();
  assert.deepEqual(facts.scopes[0].fragments.map(id => id.ref),
    ['requestSend', 'requestReceive', 'replySend', 'replyReceive', 'auditSend', 'sensorReceive']);
  assert.deepEqual(facts.orderFacts.find(fact => fact.reason === 'general-ordering'), {
    before: interactionRef('auditSend'), after: interactionRef('sensorReceive'), reason: 'general-ordering',
    scope: interaction, basis: interactionRef('auditBeforeSensor'),
  });
  assert.ok(facts.orderFacts.some(fact => fact.before.ref === 'requestSend' && fact.after.ref === 'replyReceive' &&
    fact.reason === 'same-scope-lifeline'));
  assert.equal(facts.capabilities.completeNativePartialOrder, false);
});

test('lifeline labels and selected Message captions can coincide without merging identities', () => {
  const workspace = lockerInteractionWorkspace();
  element(workspace, 'Door').properties.name = ['Code reader'];
  element(workspace, 'reply').properties.name = ['unlock'];
  const index = new NativeInteractionViewIndex(workspace, { interaction });
  const { lifelines, messages } = index.description;
  assert.deepEqual(lifelines.map(item => item.name), ['Code reader', 'Code reader']);
  assert.notDeepEqual(lifelines[0].element, lifelines[1].element);
  const both = messages.filter(item => item.name === 'unlock');
  assert.equal(both.length, 2);
  assert.notDeepEqual(both[0].sendEvent, both[1].sendEvent);
});

test('same-occurrence MessageEnds are refused at the actual native identity', () => {
  const workspace = lockerInteractionWorkspace();
  element(workspace, 'request').properties.receiveEvent = [{ ref: 'requestSend' }];
  assert.throws(() => describe(workspace), diagnostic('native-interaction-message-roles'));
});

test('a native GeneralOrdering contradiction refuses the selected order facts', () => {
  const workspace = lockerInteractionWorkspace();
  const ordering = element(workspace, 'auditBeforeSensor');
  ordering.properties = { before: [{ ref: 'requestReceive' }], after: [{ ref: 'requestSend' }] };
  assert.throws(() => describe(workspace), diagnostic('native-interaction-order-cycle'));
});

test('exhausted or malformed native Interaction limits are located errors', () => {
  assert.throws(() => describe(undefined, { maxInteractionSteps: 250 }),
    diagnostic('native-interaction-budget', 'inconclusive'));
  assert.throws(() => describe(undefined, { maxInteractionSteps: 0 }),
    diagnostic('native-interaction-options', 'malformed-transport'));
});
