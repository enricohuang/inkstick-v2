import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeOperationIndex, SemanticDataError } from '@inkstick/core';

const input = await readFile(new URL('../examples/semantic/parcel-method.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(input);
const entry = (model, id) => model.resources[0].elements.find(element => element.id === id);
const identity = ref => ({ resource: 'urn:example:parcel-method', ref });
const operation = identity('Route');
const refs = (...names) => names.map(ref => ({ ref }));
const names = identities => identities.map(identity => identity.ref);
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('Operation sequences preserve parameter order including inout in both subsets', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativeOperationIndex({ ...fixture(), umlVersion });
    const signature = index.signature(operation);
    assert.deepEqual(names(signature.parameters), ['OpParcel', 'OpCode', 'OpLane']);
    assert.deepEqual(names(signature.inputParameters), ['OpParcel', 'OpCode']);
    assert.deepEqual(names(signature.outputParameters), ['OpCode', 'OpLane']);
    assert.deepEqual(names(signature.returnParameters), ['OpLane']);
    assert.deepEqual([signature.lower, signature.upper, signature.isOrdered, signature.isUnique], ['1', '1', false, true]);
    assert.doesNotThrow(() => index.assertOperations());
  }
});

test('return Type and arbitrary precision bounds derive from the explicit return Parameter', () => {
  const input = fixture();
  const result = entry(input, 'OpLane');
  Object.assign(result.properties, { type: refs('Sorter'), lowerValue: refs('Minimum'), upperValue: refs('Maximum'), isOrdered: [true], isUnique: [false] });
  input.resources[0].elements.push({ id: 'Minimum', metaclass: 'LiteralInteger', properties: { value: [{ integer: '9007199254740993' }] } },
    { id: 'Maximum', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } });
  const index = new NativeOperationIndex(input);
  assert.deepEqual(index.type(operation), identity('Sorter'));
  const signature = index.signature(operation);
  assert.deepEqual([signature.lower, signature.upper, signature.isOrdered, signature.isUnique], ['9007199254740993', '*', true, false]);
});

test('a void Operation keeps no derived Type or multiplicity', () => {
  const input = fixture();
  entry(input, 'OpLane').properties.direction = ['out'];
  const index = new NativeOperationIndex(input);
  const signature = index.signature(operation);
  assert.deepEqual(signature.returnParameters, []);
  assert.equal(Object.hasOwn(signature, 'type'), false);
  assert.equal(Object.hasOwn(signature, 'lower'), false);
  assert.equal(Object.hasOwn(signature, 'upper'), false);
  assert.deepEqual([signature.isOrdered, signature.isUnique], [false, true]);
});

test('inverse-only membership does not invent a multi-parameter sequence', () => {
  const input = fixture();
  delete entry(input, 'Route').properties.ownedParameter;
  for (const ref of ['OpParcel', 'OpLane', 'OpCode']) entry(input, ref).properties.operation = refs('Route');
  const index = new NativeOperationIndex(input);
  assert.throws(() => index.signature(operation), hasCode('operation-parameter-order-inconclusive'));
  assert.deepEqual(index.returnResult(operation), [identity('OpLane')]);
});

test('an explicit derived return assertion must equal the selected Parameter field', () => {
  const input = fixture();
  entry(input, 'Route').properties.isOrdered = [true];
  const result = new NativeOperationIndex(input).inspect();
  assert.equal(result.status, 'invalid');
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['Operation-isOrdered.1-spec', '/resources/0/elements/1/properties/isOrdered'],
  ]);
});

test('inout Parameters cannot be exceptions or combine exception with stream', () => {
  const input = fixture();
  Object.assign(entry(input, 'OpCode').properties, { isException: [true], isStream: [true] });
  const result = new NativeOperationIndex(input).inspect();
  assert.equal(result.status, 'invalid');
  assert.deepEqual(result.diagnostics.map(issue => issue.code), ['Parameter-not_exception', 'Parameter-stream_and_exception']);
});

test('a competing return Parameter violates the native Operation return rule', () => {
  const input = fixture();
  entry(input, 'OpCode').properties.direction = ['return'];
  assert.throws(() => new NativeOperationIndex(input), hasCode('Operation-at_most_one_return'));
});
