import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeFumlLocusEvaluator, SemanticDataError } from '@inkstick/core';
import { parcelLocusModel, parcelLocusRef, parcelLocusRequest } from '../examples/semantic/parcel-locus.mjs';

const { values, ...environment } = parcelLocusRequest;
const index = (model = parcelLocusModel(), locus = {}) =>
  new NativeFumlLocusEvaluator(model, { ...environment, locus: { ...environment.locus, ...locus } });
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('a persistent locus keeps typed object features and unique stable references', () => {
  const evaluator = index();
  const before = evaluator.snapshot();
  const now = evaluator.evaluate(values[0]);
  const object = now.locus.extensionalValues[0];
  assert.equal(object.kind, 'Object');
  assert.deepEqual(object.types, [parcelLocusRef('Parcel')]);
  assert.equal(object.featureValues[0].values[0].value, 'Parcel 代碼 205');
  assert.deepEqual(now.evaluations[0].value, { kind: 'Reference', referent: object.identity });
  assert.equal(object.identity.identifier, 'receiving#1');
  const later = evaluator.evaluate(values[0]);
  assert.deepEqual(later.locus.extensionalValues.map(item => item.identity.identifier), ['receiving#1', 'receiving#2']);
  assert.equal(before.extensionalValues.length, 0);
  assert.equal(now.locus.extensionalValues.length, 1);
  assert.ok(Object.isFrozen(object));
});

test('Activity instance creation uses one allocated execution and one qualified referent', () => {
  const report = index().evaluate(values[1]);
  const [execution] = report.locus.extensionalValues;
  assert.equal(report.locus.extensionalValues.length, 1);
  assert.equal(execution.kind, 'ActivityExecution');
  assert.deepEqual(execution.context, execution.identity);
  assert.deepEqual(execution.parameterValues, []);
  assert.equal(execution.activationGroup, null);
  assert.deepEqual(report.evaluations[0].value.referent, execution.identity);
  assert.equal(report.evaluations[0].trace.filter(item => item.method === 'Locus.add').length, 2);
});

test('failed capacity checks leave both the locus and identifier counter available', () => {
  const evaluator = index(undefined, { maxObjects: 1 });
  const before = evaluator.snapshot();
  assert.throws(() => evaluator.evaluateMany(values), diagnostic('fuml-locus-object-budget-exhausted'));
  assert.equal(evaluator.snapshot(), before);
  const allocated = evaluator.evaluate(values[0]);
  assert.equal(allocated.evaluations[0].value.referent.identifier, 'receiving#1');
});

test('mixed native classifiers need an explicit first classifier for the factory', () => {
  const model = parcelLocusModel();
  model.resources[0].elements.find(item => item.id === 'registration').properties.classifier.push({ ref: 'Parcel' });
  assert.throws(() => index(model).evaluate(values[1]), diagnostic('fuml-classifier-choice-required'));
  const selected = index(model, {
    classifierChoices: [{ instance: parcelLocusRef('registration'), first: parcelLocusRef('Register') }],
  }).evaluate(values[1]);
  assert.equal(selected.locus.extensionalValues[0].kind, 'ActivityExecution');
  const choice = selected.evaluations[0].trace.find(item => item.classifierChoice).classifierChoice;
  assert.deepEqual(choice.selected, parcelLocusRef('Register'));
  assert.equal(choice.policy, 'explicit');
});

test('the factory can create and destroy an execution while keeping prior snapshots', () => {
  const evaluator = index();
  const allocated = evaluator.createExecution(parcelLocusRef('Register'));
  assert.equal(allocated.execution.kind, 'ActivityExecution');
  assert.deepEqual(allocated.execution.context, allocated.execution.identity);
  const destroyed = evaluator.destroyExecution(allocated.execution.identity);
  assert.deepEqual(destroyed.destroyed.identity, allocated.execution.identity);
  assert.deepEqual(destroyed.locus.extensionalValues, []);
  assert.equal(allocated.locus.extensionalValues.length, 1);
  assert.equal(evaluator.createExecution(parcelLocusRef('Register')).execution.identity.identifier, 'receiving#2');
});

test('a fork shares the committed snapshot and allocates new state independently', () => {
  const evaluator = index();
  evaluator.evaluate(values[0]);
  const child = evaluator.fork();
  assert.equal(child.snapshot(), evaluator.snapshot());
  child.evaluate(values[1]);
  assert.equal(child.snapshot().extensionalValues.length, 2);
  assert.equal(evaluator.snapshot().extensionalValues.length, 1);
});
