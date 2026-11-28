import assert from 'node:assert/strict';
import test from 'node:test';
import { describeNativeInteraction, describeNativeTiming, SemanticDataError } from '@inkstick/core';
import { interaction, interactionRef, lockerTimingWorkspace, temporalElements } from '../examples/semantic/locker-timing-facts.mjs';

const describe = (workspace = lockerTimingWorkspace(), options = {}) =>
  describeNativeTiming(workspace, { interaction, temporalElements, ...options });
const element = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const refusal = (code, category = 'invalid-model') => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && item.category === category && item.hint && item.path);

test('StateInvariant retains its actual single Lifeline, Constraint and opaque condition', () => {
  const workspace = lockerTimingWorkspace();
  const [invariant] = describe(workspace).invariants;
  assert.deepEqual([invariant.element, invariant.covered, invariant.constraint, invariant.specification.element],
    ['CodeChecked', 'Door', 'CodeCondition', 'CodePredicate'].map(interactionRef));
  assert.equal(invariant.specification.caption, 'code verified');
  assert.equal(describe(workspace).capabilities.inferredPersistentState, false);
  assert.throws(() => describeNativeInteraction(workspace, { interaction }),
    refusal('native-interaction-fragment-unsupported', 'unsupported-capability'));
});

test('actual ordered temporal events remain independent of unordered native firstEvent facts', () => {
  const workspace = lockerTimingWorkspace();
  const [time, duration] = describe(workspace).observations;
  assert.deepEqual(time.firstEvents, [true]);
  assert.equal(element(workspace, 'Sent').properties.firstEvent, undefined);
  assert.deepEqual(duration.events.map(event => event.element), ['requestSend', 'requestReceive'].map(interactionRef));
  assert.ok(duration.events.every(event => event.inSelectedInteraction));
  assert.deepEqual(duration.firstEvents, [false, true]);
  assert.equal(duration.firstEventOrder, 'native-unordered');
});

test('closed DurationInterval preserves separately owned exact bound values', () => {
  const [constraint] = describe().constraints;
  assert.equal(constraint.status, 'closed-literal');
  assert.deepEqual(constraint.interval, interactionRef('ResponseInterval'));
  assert.deepEqual(constraint.minimum.literal, {
    element: interactionRef('MinimumValue'), kind: 'real', text: '0.125', coefficient: '125', scale: 3,
  });
  assert.deepEqual(constraint.maximum.literal, {
    element: interactionRef('MaximumValue'), kind: 'real', text: '2.50e1', coefficient: '250', scale: 1,
  });
  assert.ok(Object.isFrozen(constraint.maximum.literal));
});

test('a symbolic Duration retains its Observation and exterior event as passive facts', () => {
  const workspace = lockerTimingWorkspace();
  element(workspace, 'Sent').properties.event = [{ ref: 'ParcelService' }];
  const report = describe(workspace);
  const observed = report.expressions.find(item => item.element.ref === 'ObservedSpan');
  assert.equal(observed.status, 'symbolic');
  assert.deepEqual(observed.observations, [interactionRef('Elapsed')]);
  assert.equal(observed.literal, undefined);
  assert.deepEqual(report.observations[0].events, [
    { element: interactionRef('ParcelService'), metaclass: 'Package', inSelectedInteraction: false },
  ]);
});

test('inverted exact bounds and negative values produce located refusals', () => {
  const workspace = lockerTimingWorkspace();
  element(workspace, 'MinimumValue').properties.value = [{ real: '25.0000000000000001' }];
  assert.throws(() => describe(workspace), refusal('native-timing-interval-order'));
  element(workspace, 'MinimumValue').properties.value = [{ real: '-0.125' }];
  assert.throws(() => describe(workspace), refusal('native-timing-negative-literal', 'unsupported-capability'));
});

test('explicit temporal selections are bounded and unique', () => {
  assert.throws(() => describe(undefined, { temporalElements: [temporalElements[0], temporalElements[0]] }),
    refusal('native-timing-selection', 'malformed-transport'));
  assert.throws(() => describe(undefined, { temporalElements: [interactionRef('Door')] }),
    refusal('native-timing-selection-kind', 'unsupported-capability'));
});
