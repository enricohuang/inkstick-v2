import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeBehaviorIndex, NativeReferenceRelations, SemanticDataError } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/parcel-method.model.json', import.meta.url), 'utf8');
const model = () => JSON.parse(source);
const entry = (input, id) => input.resources[0].elements.find(element => element.id === id);
const identity = ref => ({ resource: 'urn:example:parcel-method', ref });
const method = identity('Routing');
const refs = (...names) => names.map(ref => ({ ref }));
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('method context uses exact BehavioredClassifier ownership', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const relations = new NativeReferenceRelations({ ...model(), umlVersion });
    const index = new NativeBehaviorIndex(relations);
    assert.deepEqual(index.context(method), identity('Sorter'));
    assert.deepEqual(index.firstBehavioredClassifier(identity('Parcel')), identity('Routing'));
    assert.equal(index.featureOfContextClassifier(method), true);
    assert.equal(index.inspectMethods().status, 'pass-facet');
    assert.doesNotThrow(() => index.assertMethods());
  }
});

test('direction filters preserve declared order and include inout in both sets', () => {
  const index = new NativeBehaviorIndex(model());
  assert.deepEqual(index.parameters(method).map(parameter => parameter.ref), ['Parcel', 'Code', 'Lane']);
  assert.deepEqual(index.inputParameters(method).map(parameter => parameter.ref), ['Parcel', 'Code']);
  assert.deepEqual(index.outputParameters(method).map(parameter => parameter.ref), ['Code', 'Lane']);
});

test('count matching uses admitted inverse Operation membership', () => {
  const input = model();
  delete entry(input, 'Route').properties.ownedParameter;
  for (const name of ['OpLane', 'OpParcel', 'OpCode']) entry(input, name).properties.operation = refs('Route');
  const index = new NativeBehaviorIndex(input);
  assert.equal(index.parametersMatch(method), true);
  assert.deepEqual(index.parameters(method).map(parameter => parameter.ref), ['Parcel', 'Code', 'Lane']);
});

test('method parameter mismatch retains the owning Behavior path', () => {
  const input = model();
  entry(input, 'Routing').properties.ownedParameter = refs('Parcel', 'Lane');
  const index = new NativeBehaviorIndex(input);
  assert.equal(index.parametersMatch(method), false);
  assert.equal(index.inspectMethods().status, 'invalid');
  assert.deepEqual(index.inspectMethods().diagnostics.map(({ code, path }) => [code, path]), [
    ['Behavior-parameters_match', '/resources/0/elements/5/properties/ownedParameter'],
  ]);
});

test('two methods for the same specification in a context fail the native predicate', () => {
  const input = model();
  entry(input, 'Sorter').properties.ownedBehavior.push(...refs('Other'));
  input.resources[0].elements.push({ id: 'Other', metaclass: 'OpaqueBehavior', properties: { specification: refs('Route') } });
  const index = new NativeBehaviorIndex(input);
  assert.equal(index.mostOneBehavior(method), false);
  assert.equal(index.inspectMethods().diagnostics.filter(issue => issue.code === 'Behavior-most_one_behavior').length, 2);
});

test('a bounded query admits explicit preparation accounting and reports insufficient work', () => {
  let preparations = 0;
  const relations = new NativeReferenceRelations(model());
  const index = new NativeBehaviorIndex(relations, { maxSteps: 2, consumeIndexWork: () => { preparations++; } });
  assert.ok(preparations > 0);
  assert.throws(() => index.parameters(method), hasCode('behavior-work-budget-exhausted'));
});
