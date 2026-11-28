import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeFumlExecutionParameters, SemanticDataError, fumlParameterSources } from '@inkstick/core';
import {
  parcelParameterCommands, parcelParameterModel, parcelParameterOptions, parcelParameterRef,
} from '../examples/semantic/parcel-parameters.mjs';
import { parcelPrimitiveTypes } from '../examples/semantic/parcel-literals.mjs';

const service = (options = {}) => new NativeFumlExecutionParameters(parcelParameterModel(), { ...parcelParameterOptions, ...options });
const bool = value => ({ kind: 'BooleanValue', type: parcelPrimitiveTypes.types.Boolean, value });
const set = (id, ...values) => ({ op: 'set', parameter: parcelParameterRef(id), values });
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('output selection uses actual directions and keeps the store iteration order', () => {
  const index = service();
  const operations = index.apply([
    set('receipt', bool(true)), set('provided', bool(true)), set('handoff', bool(false)),
    set('internal', bool(false)), set('stored', bool(true)), { op: 'outputs' },
  ]);
  assert.deepEqual(operations.results.at(-1).value.map(item => item.parameter.ref), ['receipt', 'handoff', 'stored']);
  assert.equal(operations.snapshot, index.snapshot());
  assert.ok(Object.isFrozen(operations.snapshot.parameterValues));
  for (const event of operations.trace) {
    assert.equal(event.sourceMethod, fumlParameterSources.methods[event.method].sourceId);
  }
});

test('replacement preserves earlier observations and empty values remain present', () => {
  const index = service();
  const first = index.setParameterValue(parcelParameterRef('stored'), [bool(true)]);
  const result = index.apply([
    { op: 'get', parameter: parcelParameterRef('stored') },
    set('stored'),
    { op: 'get', parameter: parcelParameterRef('missing') },
  ]);
  assert.equal(first.snapshot.parameterValues[0].values[0].value, true);
  assert.equal(result.results[0].value.values[0].value, true);
  assert.deepEqual(index.snapshot().parameterValues[0].values, []);
  assert.equal(result.results[2].value, null);
});

test('copies detach value records and preserve the exact runtime referent', () => {
  const model = parcelParameterModel();
  const index = new NativeFumlExecutionParameters(model, parcelParameterOptions);
  const result = index.apply(parcelParameterCommands(model));
  const copied = result.results[3].value.values[0];
  const stored = result.snapshot.parameterValues.find(item => item.parameter.ref === 'receipt').values[0];
  assert.deepEqual(copied, stored);
  assert.notEqual(copied, stored);
  assert.equal(copied.value, '9007199254740993');
  const value = { kind: 'Reference', referent: { locus: 'dispatch', identifier: 'dispatch#1' } };
  index.setParameterValue(parcelParameterRef('receipt'), [value]);
  const reference = index.copyParameterValue(parcelParameterRef('receipt')).results[0].value.values[0];
  assert.deepEqual(reference.referent, value.referent);
  assert.notEqual(reference, index.snapshot().parameterValues.find(item => item.parameter.ref === 'receipt').values[0]);
});

test('parameter collections retain distinct Values with equal scalars', () => {
  const index = service();
  const value = bool(true);
  const result = index.setParameterValue(parcelParameterRef('stored'), [value, value, bool(true)]);
  assert.equal(result.snapshot.parameterValues[0].values.length, 2);
});

test('a malformed Value after a valid operation rolls back the batch', () => {
  const index = service();
  index.setParameterValue(parcelParameterRef('stored'), [bool(true)]);
  const before = index.snapshot();
  assert.throws(() => index.apply([set('stored', bool(false)), set('receipt', null)]),
    diagnostic('invalid-fuml-runtime-value'));
  assert.equal(index.snapshot(), before);
});

test('parameter trace exhaustion does not commit staged values', () => {
  const index = service({ maxTraceEvents: 2 });
  const before = index.snapshot();
  assert.throws(() => index.apply([set('stored', bool(true)), { op: 'outputs' }]),
    diagnostic('fuml-trace-budget-exhausted'));
  assert.equal(index.snapshot(), before);
});
