import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeAssociationIndex, SemanticDataError, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/route-associations.model.json', import.meta.url), 'utf8');
const data = () => JSON.parse(source);
const resource = 'urn:example:parcel-routes';
const identity = ref => ({ ref, resource });
const refs = (...names) => names.map(ref => ({ ref }));
const row = (input, id) => input.resources[0].elements.find(element => element.id === id);
const query = (input = data(), options) => new NativeAssociationIndex(parseUmlModelJson(input), options);

test('the end type set and positional subtype rule agree for both declared native releases', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = query({ ...data(), umlVersion });
    assert.deepEqual(index.endTypes(identity('TrackedRoute')).map(type => type.ref).sort(), ['Depot', 'TrackedParcel']);
    assert.deepEqual(index.inspect(), { status: 'pass-facet', associations: 2, checkedSpecializations: 1, diagnostics: [], fullModelValidation: false });
    assert.doesNotThrow(() => index.assertAssociations());
  }
});

test('reversing memberEnd order changes positional conformance while retaining endType set', () => {
  const input = data();
  row(input, 'TrackedRoute').properties.memberEnd.reverse();
  const index = query(input);
  assert.deepEqual(index.endTypes(identity('TrackedRoute')).map(type => type.ref).sort(), ['Depot', 'TrackedParcel']);
  const report = index.inspect();
  assert.equal(report.status, 'invalid');
  assert.equal(report.diagnostics.filter(issue => issue.code === 'Association-specialized_end_types' && issue.elementId === 'TrackedRoute').length, 2);
});

test('inferred membership cannot establish declaration order for specialization', () => {
  const input = data();
  delete row(input, 'Route').properties.memberEnd;
  const result = query(input).inspect();
  assert.equal(result.status, 'inconclusive');
  assert.equal(result.diagnostics[0].code, 'association-end-order-inconclusive');
});

test('a n-ary Association requires ownership of a classifier-held member end and matching arity', () => {
  const input = data();
  row(input, 'Route').properties.memberEnd.push(...refs('externalEnd'));
  row(input, 'Depot').properties.ownedAttribute = refs('externalEnd');
  input.resources[0].elements.push({ id: 'externalEnd', metaclass: 'Property', properties: { type: refs('Depot') } });
  const result = query(input).inspect();
  assert.equal(result.status, 'invalid');
  assert.deepEqual(result.diagnostics.map(({ code, elementId }) => [code, elementId]), [
    ['Association-association_ends', 'Route'], ['Association-specialized_end_number', 'TrackedRoute'],
  ]);
});

test('end typing and aggregation report independent native constraints', () => {
  const input = data();
  row(input, 'depotEnd').properties.aggregation = ['composite'];
  row(input, 'parcelEnd').properties = { aggregation: ['shared'] };
  const result = query(input).inspect();
  assert.equal(result.status, 'invalid');
  assert.deepEqual(result.diagnostics.map(({ code, elementId }) => [code, elementId]), [
    ['Association-ends_must_be_typed', 'parcelEnd'], ['Association-binary_associations', 'Route'],
  ]);
});

test('finite Association work exhaustion reports inconclusive with a canonical path', () => {
  const index = query(data(), { maxSteps: 1 });
  assert.equal(index.inspect().status, 'inconclusive');
  assert.throws(() => index.assertAssociations(), error => error instanceof SemanticDataError &&
    error.diagnostics.some(issue => issue.code === 'association-work-budget-exhausted' && issue.path.endsWith('/properties/memberEnd')));
});
