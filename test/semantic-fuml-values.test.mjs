import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeFumlValueEvaluator, SemanticDataError } from '@inkstick/core';
import { parcelValueModel, parcelValueRequest } from '../examples/semantic/parcel-values.mjs';
import { parcelLiteralRef, parcelPrimitiveTypes } from '../examples/semantic/parcel-literals.mjs';

const { values, ...environment } = parcelValueRequest;
const evaluator = (model = parcelValueModel(), limits = {}) => new NativeFumlValueEvaluator(model, { ...environment, ...limits });
const element = (model, id) => model.resources[0].elements.find(item => item.id === id);
const rejects = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('DataValue initializes inherited feature identities and preserves stored Slot order', () => {
  const report = evaluator().evaluate(values[0]);
  assert.equal(report.value.kind, 'DataValue');
  assert.deepEqual(report.value.type, parcelLiteralRef('ScannedMark'));
  const [feature] = report.value.featureValues;
  assert.deepEqual(feature.feature, parcelLiteralRef('scans'));
  assert.deepEqual(feature.values, ['barcode present', 'weight recorded'].map(value => ({
    kind: 'StringValue', type: parcelPrimitiveTypes.types.String, value,
  })));
  assert.equal(feature.position, '0');
  assert.ok(report.trace.some(item => item.method === 'StructuredValue.addFeatureValuesForType'));
  assert.ok(report.trace.some(item => item.method === 'LiteralNullEvaluation.evaluate'));
  assert.ok(Object.isFrozen(feature.values));
});

test('EnumerationValue identifies its native Enumeration and EnumerationLiteral', () => {
  const report = evaluator().evaluate(values[1]);
  assert.deepEqual(report.value, {
    kind: 'EnumerationValue', type: parcelLiteralRef('Handling'), literal: parcelLiteralRef('priority'),
  });
  assert.equal(report.trace.at(-1).method, 'InstanceValueEvaluation.evaluate');
});

test('duplicate native Slots for one feature are rejected', () => {
  const model = parcelValueModel();
  element(model, 'received').properties.slot.push({ ref: 'duplicate' });
  model.resources[0].elements.push({
    id: 'duplicate', metaclass: 'Slot', properties: { definingFeature: [{ ref: 'scans' }] },
  });
  assert.throws(() => evaluator(model).evaluate(values[0]), rejects('fuml-duplicate-slot-feature'));
});

test('recursive DataValue expansion is inconclusive without an object reference', () => {
  const model = parcelValueModel();
  element(model, 'observedScans').properties.value = [{ ref: 'self' }];
  model.resources[0].elements.push({
    id: 'self', metaclass: 'InstanceValue', properties: { instance: [{ ref: 'received' }] },
  });
  assert.throws(() => evaluator(model).evaluate(values[0]), rejects('fuml-recursive-data-value-inconclusive'));
});

test('a Class instance needs an explicit locus to create a runtime object', () => {
  const model = parcelValueModel();
  element(model, 'parcel').properties.packagedElement.push({ ref: 'Shipment' });
  model.resources[0].elements.push({ id: 'Shipment', metaclass: 'Class', properties: {} });
  element(model, 'received').properties.classifier = [{ ref: 'Shipment' }];
  assert.throws(() => evaluator(model).evaluate(values[0]), rejects('fuml-object-instance-unavailable'));
});

test('nested literal trace events share the atomic batch budget', () => {
  const index = evaluator(undefined, { maxTraceEvents: 31 });
  assert.equal(index.evaluate(values[0]).value.kind, 'DataValue');
  assert.throws(() => index.evaluateMany(values), rejects('fuml-trace-budget-exhausted'));
});
