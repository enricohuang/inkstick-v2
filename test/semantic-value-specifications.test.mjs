import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeStoredPropertyIndex, NativeValueSpecificationIndex, SemanticDataError, parseNativeValueQueryRequests } from '@inkstick/core';

const input = await readFile(new URL('../examples/semantic/shipping-label.model.json', import.meta.url), 'utf8');
const model = () => JSON.parse(input);
const identity = ref => ({ ref, resource: 'urn:example:shipping-label' });
const request = (ref, query) => ({ value: identity(ref), query });
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('literal queries preserve exact values, native defaults and typed overrides across both editions', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const values = new NativeValueSpecificationIndex({ ...model(), umlVersion });
    assert.equal(values.integerValue(identity('Sequence')), '9007199254740993');
    assert.equal(values.realValue(identity('Weight')), '1.2300e-7');
    assert.equal(values.booleanValue(identity('Insured')), false);
    assert.equal(values.unlimitedValue(identity('Unlimited')), '*');
    assert.equal(values.realValue(identity('Sequence')), null);
    assert.equal(values.query(identity('Weight'), 'realValue').nativeOperation, 'LiteralReal-realValue');
  }
});

test('null, unset String and the empty String have distinct query results', () => {
  const document = model();
  document.resources[0].elements.push({ id: 'Empty', metaclass: 'LiteralString', properties: { value: [''] } },
    { id: 'Absent', metaclass: 'LiteralString', properties: {} });
  const values = new NativeValueSpecificationIndex(new NativeStoredPropertyIndex(document));
  assert.equal(values.stringValue(identity('Empty')), '');
  assert.equal(values.stringValue(identity('Absent')), null);
  assert.equal(values.isNull(identity('Absent')), false);
  assert.equal(values.isNull(identity('Unset')), true);
  assert.equal(values.isComputable(identity('Unset')), true);
});

test('StringExpression uses declared order, and each nested subExpression contributes in turn', () => {
  const document = model();
  document.resources[0].elements[0].properties.operand.reverse();
  document.resources[0].elements.push({ id: 'Wrapper', metaclass: 'StringExpression', properties: { subExpression: [{ ref: 'Label' }] } });
  const values = new NativeValueSpecificationIndex(document);
  assert.equal(values.stringValue(identity('Wrapper')), '309Shipment #');
  assert.equal(values.query(identity('Label'), 'stringValue').nativeOperation, 'StringExpression-stringValue');
  assert.equal(values.isComputable(identity('Label')), false);
});

test('an unspecified String component reports an inconclusive concatenation', () => {
  const document = model();
  document.resources[0].elements[1].properties = {};
  assert.throws(() => new NativeValueSpecificationIndex(document).stringValue(identity('Label')), hasCode('StringExpression-stringValue-spec'));
});

test('a batch shares one work budget and an expression has a bounded String result', () => {
  const query = request('Sequence', 'integerValue');
  const values = new NativeValueSpecificationIndex(model(), { maxSteps: 3 });
  assert.equal(values.query(query.value, query.query).value.value, '9007199254740993');
  assert.throws(() => values.queryMany([query, query]), hasCode('native-value-query-work-budget-exhausted'));
  const narrow = new NativeValueSpecificationIndex(model(), { maxStringLength: 11 });
  assert.throws(() => narrow.stringValue(identity('Label')), hasCode('native-value-string-budget-exhausted'));
});

test('JSON and shared passive records yield the same immutable requests', () => {
  const value = identity('Unset');
  const input = [{ value, query: 'isNull' }, { value, query: 'isComputable' }];
  const parsed = parseNativeValueQueryRequests(input);
  assert.deepEqual(parsed, parseNativeValueQueryRequests(JSON.stringify(input)));
  assert.throws(() => { parsed[0].value.ref = 'Absent'; }, TypeError);
});

test('request accessors, cycles and excess counts are diagnosed before query dispatch', () => {
  let touches = 0;
  const accessor = { query: 'isNull', get value() { touches++; return identity('Unset'); } };
  const loop = [];
  loop.push(loop);
  assert.throws(() => parseNativeValueQueryRequests([accessor]), hasCode('non-passive-value-query'));
  assert.equal(touches, 0);
  assert.throws(() => parseNativeValueQueryRequests(loop), hasCode('non-passive-value-query'));
  assert.throws(() => parseNativeValueQueryRequests(Array.from({ length: 65 }, () => request('Unset', 'isNull'))), hasCode('value-query-request-limit'));
});

test('unknown operations and historical releases retain unsupported capability boundaries', () => {
  assert.throws(() => parseNativeValueQueryRequests([request('Unset', 'isCompatibleWith')]), hasCode('native-value-query-unavailable'));
  assert.throws(() => new NativeValueSpecificationIndex({ ...model(), umlVersion: '2.3' }), hasCode('native-value-query-policy-unavailable'));
});
