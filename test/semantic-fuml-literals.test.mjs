import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NativeFumlLiteralEvaluator, SemanticDataError, fumlLiteralSources, parseFumlLiteralRequest,
} from '@inkstick/core';
import {
  parcelLiteralModel, parcelLiteralRef, parcelLiteralRequest, parcelPrimitiveTypes,
} from '../examples/semantic/parcel-literals.mjs';

const { values, ...environment } = parcelLiteralRequest;
const evaluator = (model = parcelLiteralModel(), options = {}) =>
  new NativeFumlLiteralEvaluator(model, { ...environment, ...options });
const rejects = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);
const record = (model, id) => model.resources[0].elements.find(item => item.id === id);
const add = (model, entry) => {
  model.resources[0].elements.push(entry);
  record(model, 'parcel').properties.packagedElement.push({ ref: entry.id });
};

test('fUML literals preserve native Type identities and exact numeric values', () => {
  const result = evaluator().evaluateMany(values);
  assert.deepEqual(result.map(item => item.value), [
    { kind: 'BooleanValue', type: parcelPrimitiveTypes.types.Boolean, value: true },
    { kind: 'IntegerValue', type: parcelPrimitiveTypes.types.Integer, value: '9007199254740993' },
    { kind: 'RealValue', type: parcelPrimitiveTypes.types.Real, value: '4.25e-7' },
    { kind: 'StringValue', type: parcelPrimitiveTypes.types.String, value: 'Priority parcel' },
    { kind: 'UnlimitedNaturalValue', type: parcelPrimitiveTypes.types.UnlimitedNatural, value: '*' },
    null,
  ]);
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result[0].trace));
  assert.equal(result[0].fullExecutor, false);
  const events = result.flatMap(item => item.trace);
  assert.deepEqual(events.map(event => event.ordinal), Array.from(events.keys()));
  for (const event of events) {
    const method = fumlLiteralSources.methods[event.method];
    assert.equal(event.sourceMethod, method.sourceId);
    assert.equal(event.sourcePath, method.sourcePath);
    assert.deepEqual(event.sourceBodySha256, method.bodySha256);
  }
});

test('literal Type takes precedence over the configured name, then the first exact name wins', () => {
  const model = parcelLiteralModel();
  add(model, { id: 'localCount', metaclass: 'PrimitiveType', properties: { name: ['Integer'] } });
  add(model, { id: 'reservedCount', metaclass: 'PrimitiveType', properties: { name: ['ReservedCount'] } });
  record(model, 'trackingNumber').properties.type = [{ ref: 'reservedCount' }];
  const local = parcelLiteralRef('localCount');
  const options = { builtInTypes: [local, parcelPrimitiveTypes.types.Integer] };
  const explicit = evaluator(model, options).evaluate(parcelLiteralRef('trackingNumber'));
  assert.deepEqual(explicit.value.type, parcelLiteralRef('reservedCount'));
  assert.equal(explicit.trace.some(item => item.method === 'ExecutionFactory.getBuiltInType'), false);
  delete record(model, 'trackingNumber').properties.type;
  const fallback = evaluator(model, options).evaluate(parcelLiteralRef('trackingNumber'));
  assert.deepEqual(fallback.value.type, local);
});

test('Null evaluation succeeds with an empty environment and ends at its visitor', () => {
  const result = evaluator(parcelLiteralModel(), { builtInTypes: [] }).evaluate(parcelLiteralRef('optionalRecord'));
  assert.equal(result.value, null);
  assert.equal(result.trace.at(-1).method, 'LiteralNullEvaluation.evaluate');
  assert.equal(result.trace.length, 4);
});

test('uninterpreted scalar and opaque literals fail with located passive diagnostics', () => {
  const model = parcelLiteralModel();
  delete record(model, 'label').properties.value;
  add(model, { id: 'expression', metaclass: 'OpaqueExpression', properties: { language: ['plain'], body: ['pending'] } });
  assert.throws(() => evaluator(model).evaluate(parcelLiteralRef('label')), rejects('fuml-literal-value-inconclusive'));
  assert.throws(() => evaluator(model).evaluate(parcelLiteralRef('expression')), rejects('fuml-value-evaluation-unavailable'));
});

test('literal batches share work, trace and output limits', () => {
  for (const [options, code] of [
    [{ maxSteps: 1 }, 'fuml-work-budget-exhausted'],
    [{ maxTraceEvents: 6 }, 'fuml-trace-budget-exhausted'],
    [{ maxOutputCharacters: 1 }, 'fuml-output-budget-exhausted'],
  ]) {
    assert.throws(() => evaluator(parcelLiteralModel(), options).evaluateMany(values), rejects(code));
  }
});

test('literal requests keep non-passive data and other release profiles out of evaluation', () => {
  assert.deepEqual(parseFumlLiteralRequest(JSON.stringify(parcelLiteralRequest)), parcelLiteralRequest);
  let read = false;
  const unsafe = { profile: 'fuml-1.4', get values() { read = true; return values; } };
  assert.throws(() => parseFumlLiteralRequest(unsafe), rejects('non-passive-fuml-request'));
  assert.equal(read, false);
  assert.throws(() => parseFumlLiteralRequest({ ...parcelLiteralRequest, profile: 'fuml-1.3' }),
    rejects('fuml-profile-unavailable'));
});
