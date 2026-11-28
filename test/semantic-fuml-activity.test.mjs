import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeFumlActivityExecutor, SemanticDataError, fumlActivationSources } from '@inkstick/core';
import { executionRef, parcelExecutionModel, parcelExecutionOptions, parcelInputs } from '../examples/semantic/parcel-execution.mjs';

const run = (options = {}, model = parcelExecutionModel()) => new NativeFumlActivityExecutor(model, {
  ...parcelExecutionOptions, ...options,
});
const invoke = executor => executor.executeBehavior(executionRef('Receive'), parcelInputs);
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('selected Activity invocation transfers exact values through shared forked tokens', () => {
  const result = invoke(run());
  assert.equal(result.status, 'executed-selected-behavior');
  assert.deepEqual(result.outputs.map(item => [item.parameter.ref, item.values[0].value]), [
    ['labelReceipt', '9007199254740993'], ['stockReceipt', '9007199254740993'],
  ]);
  const group = result.activityStateBeforeDestroy.activationGroup;
  const token = group.tokens.find(item => item.kind === 'ForkedToken');
  assert.equal(token.remainingOffersCount, 0);
  assert.equal(token.baseTokenIsWithdrawn, true);
  assert.ok(group.tokens.some(item => item.id === token.baseToken && item.kind === 'ObjectToken'));
  assert.ok(group.tokens.some(item => item.kind === 'ControlToken' && item.value === null));
  assert.deepEqual(result.sourceIssues, ['FUML14-EDGE-NOARG-MAXCOUNT']);
  const event = result.trace.find(item => item.method === 'ActivityEdgeInstance.takeOfferedTokens');
  assert.equal(event.sourceArtifact, 'FUML-1.4-PDF');
  assert.equal(event.sourceMethod, fumlActivationSources.methods[event.method].sourceId);
});

test('invocation destroys its execution and advances the persistent identifier', () => {
  const executor = run();
  const first = invoke(executor);
  assert.deepEqual(first.destroyedExecution.identity, first.execution);
  assert.deepEqual(first.destroyedExecution.types, []);
  assert.deepEqual(first.locus.extensionalValues, []);
  assert.equal(first.execution.identifier, 'intake#1');
  assert.equal(invoke(executor).execution.identifier, 'intake#2');
  assert.equal(first.activityStateBeforeDestroy.kind, 'ActivityExecution');
});

test('legacy InstanceValue activation returns its execution without publishing session state', () => {
  const executor = run();
  const initial = executor.snapshot();
  const activated = executor.activate(executionRef('activate'), parcelInputs);
  assert.equal(activated.status, 'executed-selected-activity');
  assert.equal(activated.locus.extensionalValues[0].kind, 'ActivityExecution');
  assert.equal(executor.snapshot(), initial);
});

test('native edge execution needs an explicit interpretation of the PDF and XML discrepancy', () => {
  const { edgeTakePolicy, ...environment } = parcelExecutionOptions;
  for (const options of [environment, { ...environment, edgeTakePolicy: 'xmi-1.4-noarg' }]) {
    const executor = new NativeFumlActivityExecutor(parcelExecutionModel(), options);
    const before = executor.snapshot();
    assert.throws(() => invoke(executor), diagnostic('fuml-edge-noarg-source-conflict'));
    assert.equal(executor.snapshot(), before);
  }
});

test('an incomplete invocation leaves the next identifier and native model intact', () => {
  const model = parcelExecutionModel();
  const original = structuredClone(model);
  const executor = run({}, model);
  const before = executor.snapshot();
  assert.throws(() => executor.executeBehavior(executionRef('Receive'), []), diagnostic('fuml-activity-input-missing'));
  assert.equal(executor.snapshot(), before);
  assert.deepEqual(model, original);
  assert.equal(invoke(executor).execution.identifier, 'intake#1');
});

test('scheduling uses complete native edge-order permutations', () => {
  const ids = ['recordStock', 'printLabel', 'provide', 'markReady'].map(executionRef);
  const result = invoke(run({ scheduling: { edgeOrder: ids } }));
  assert.deepEqual(result.choices.edgeOrder, ids);
  assert.throws(() => invoke(run({ scheduling: { edgeOrder: ids.slice(0, 1) } })),
    diagnostic('fuml-activity-schedule-not-permutation'));
});

test('unsupported native node execution receives a located diagnostic', () => {
  const model = parcelExecutionModel();
  model.resources[0].elements.find(item => item.id === 'duplicate').metaclass = 'JoinNode';
  assert.throws(() => invoke(run({}, model)), diagnostic('fuml-activity-node-unavailable'));
});
