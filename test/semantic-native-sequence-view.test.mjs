import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeSequenceView, render, SemanticDataError } from '@inkstick/core';
import { interaction, interactionRef, lockerSequenceWorkspace } from '../examples/semantic/locker-sequence-view.mjs';

const project = (workspace = lockerSequenceWorkspace(), options = {}) =>
  projectNativeSequenceView(workspace, 'pickup', { interaction, ...options });
const diagnostic = (code, category = 'invalid-model') => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && item.category === category && item.path && item.hint);
const occurrence = (workspace, ref) => workspace.views[0].occurrences.find(item => item.element.ref === ref);
const event = (result, path) => path.split('.').reduce((value, field) => value[field], result.diagram);

test('native Sequence projection records actual message, execution and passive guard identities', () => {
  const result = project();
  const request = result.messages.find(item => item.element.ref === 'request');
  const execution = result.executions[0];
  const operand = result.fragments.find(item => item.element.ref === 'ConfirmOperand');
  assert.deepEqual([execution.start, execution.finish, execution.covered],
    ['requestReceive', 'replySend', 'Door'].map(interactionRef));
  assert.deepEqual(request.native.receiveEvent, interactionRef('requestReceive'));
  assert.equal(event(result, request.eventPath).receiveAt, request.receivePoint);
  assert.equal(event(result, operand.eventPath).guard, 'ticket < expiry');
  assert.deepEqual(operand.native.guard.constraint, interactionRef('Guard'));
  assert.ok(result.points.some(item => item.element.ref === 'replySend' && item.scope.ref === 'ConfirmOperand'));
  assert.ok(Object.isFrozen(result.nativeOrderFacts));
});

test('changing the lifeline permutation preserves source and target bindings and native facts', () => {
  const workspace = lockerSequenceWorkspace();
  const prior = project(workspace);
  workspace.views[0].interactionView.lifelineOrder.reverse();
  const projected = project(workspace);
  assert.deepEqual(projected.diagram.participants.map(item => item.id), prior.diagram.participants.map(item => item.id).reverse());
  assert.deepEqual(projected.nativeOrderFacts, prior.nativeOrderFacts);
  assert.deepEqual(projected.messages, prior.messages);
  assert.equal(projected.capabilities.authoredLinearizationIsNativeOrder, false);
});

test('authored scope order must be complete and preserve every known occurrence edge', () => {
  const workspace = lockerSequenceWorkspace();
  const order = workspace.views[0].interactionView.linearizations[0].fragments;
  [order[0], order[1]] = [order[1], order[0]];
  assert.throws(() => project(workspace), diagnostic('native-sequence-linearization-conflict'));
  order.pop();
  assert.throws(() => project(workspace), diagnostic('native-sequence-linearization-permutation'));
});

test('a hidden actual end and a visible message in the wrong operand both refuse', () => {
  const hidden = lockerSequenceWorkspace();
  occurrence(hidden, 'requestSend').hidden = true;
  assert.throws(() => project(hidden), diagnostic('native-sequence-hidden-end'));
  const moved = lockerSequenceWorkspace();
  occurrence(moved, 'reply').parent = occurrence(moved, 'Pickup').id;
  assert.throws(() => project(moved), diagnostic('native-sequence-parent'));
});

test('native Sequence uses one shared work allowance and a versioned display carrier', () => {
  const workspace = lockerSequenceWorkspace();
  const result = project(workspace);
  assert.throws(() => project(workspace, { maxInteractionSteps: result.work.usedInteractionSteps - 1 }),
    diagnostic('native-sequence-budget', 'inconclusive'));
  workspace.views[0].interactionView.version = 2;
  assert.throws(() => project(workspace), diagnostic('native-sequence-view-version', 'unsupported-capability'));
});

test('both canonical backends paint native ends, keyed executions and passive ref frames', async () => {
  const result = project();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(result.diagram, { renderer });
    assert.match(svg, /ticket &lt; expiry/);
    assert.match(svg, /data-unknown-occurrence="lost"/);
    assert.match(svg, /data-unknown-occurrence="found"/);
    assert.match(svg, /data-sequence-reference="true"/);
    assert.ok(layout.executions.some(item => item.execution === result.executions[0].executionKey));
    assert.ok(layout.rows.some(row => row.event.point === result.messages[0].receivePoint));
  }
});
