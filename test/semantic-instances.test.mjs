import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeInstanceIndex, SemanticDataError } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/shelf-instances.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(source);
const element = (model, id) => model.resources[0].elements.find(entry => entry.id === id);
const refs = (...ids) => ids.map(ref => ({ ref }));

test('a slot accepts an InstanceValue whose classifier specializes its defining feature Type', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativeInstanceIndex({ ...fixture(), umlVersion });
    assert.deepEqual(index.inspect(), { status: 'pass-facet', instances: 2, slots: 1, instanceValues: 1, diagnostics: [], fullModelValidation: false });
    assert.doesNotThrow(() => index.assertInstances());
    assert.equal(index.inspect(), index.inspect());
  }
});

test('feature eligibility follows the declared classifier and property identity', () => {
  const input = fixture();
  element(input, 'LocalShelf').properties.classifier = refs('Book');
  const index = new NativeInstanceIndex(input);
  assert.throws(() => index.assertInstances(), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'InstanceSpecification-defining_feature' && error.diagnostics[0].elementId === 'ShelfItem');
});

test('one instance cannot have two slots for the same defining feature', () => {
  const input = fixture();
  const contents = input.resources[0].elements;
  contents.push({ id: 'DuplicateSlot', metaclass: 'Slot', properties: { definingFeature: refs('item') } });
  element(input, 'LocalShelf').properties.slot.push(...refs('DuplicateSlot'));
  const result = new NativeInstanceIndex(input).inspect();
  assert.ok(result.diagnostics.some(issue => issue.code === 'InstanceSpecification-structural_feature' && issue.elementId === 'DuplicateSlot'));
});

test('an unrelated InstanceValue classifier fails the native Type check', () => {
  const input = fixture();
  element(input, 'WorkshopManual').properties.classifier = refs('Shelf');
  assert.deepEqual(new NativeInstanceIndex(input).inspect().diagnostics.map(({ code, path }) => [code, path]), [
    ['slot-value-type', '/resources/0/elements/7/properties/instance'],
  ]);
});

test('an unclassified InstanceValue gives an inconclusive Type diagnostic', () => {
  const input = fixture();
  delete element(input, 'WorkshopManual').properties.classifier;
  const result = new NativeInstanceIndex(input).inspect();
  assert.equal(result.status, 'inconclusive');
  assert.equal(result.diagnostics[0].code, 'instance-value-classification-inconclusive');
});

test('native multiplicity applies to known counts of represented instances', () => {
  const input = fixture();
  delete element(input, 'ShelfItem').properties.value;
  const result = new NativeInstanceIndex(input).inspect();
  assert.equal(result.status, 'invalid');
  assert.equal(result.diagnostics[0].code, 'slot-value-multiplicity');
});
