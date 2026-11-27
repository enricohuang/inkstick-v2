import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeStoredPropertyIndex } from '@inkstick/core';

const uri = 'urn:example:stored-values';
const element = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const identity = ref => ({ ref, resource: uri });
const query = elements => new NativeStoredPropertyIndex({
  format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [{ uri, elements }],
});
const codes = index => index.inspect().diagnostics.map(diagnostic => diagnostic.code);

test('exact native primitive atoms cover each supported primitive family', () => {
  const model = query([
    element('true', 'LiteralBoolean', { value: [true] }),
    element('count', 'LiteralInteger', { value: [{ integer: '900719925474099312348' }] }),
    element('max', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }] }),
    element('factor', 'LiteralReal', { value: [{ real: '6.02e400' }] }),
    element('empty', 'LiteralString', { value: [''] }),
  ]);
  assert.deepEqual(model.inspect(), {
    status: 'pass-facet', checkedFields: 5, diagnostics: [], fullModelValidation: false,
  });
});

test('an incorrect atom and an incorrect target metaclass carry exact field paths', () => {
  const report = query([
    element('factor', 'LiteralReal', { value: [{ integer: '1' }] }),
    element('slot', 'Property', { type: [{ ref: 'comment' }] }),
    element('comment', 'Comment'),
  ]).inspect();
  assert.equal(report.status, 'invalid');
  assert.deepEqual(report.diagnostics.map(({ code, path }) => [code, path]), [
    ['native-property-type', '/resources/0/elements/0/properties/value/0'],
    ['native-property-type', '/resources/0/elements/1/properties/type/0'],
  ]);
});

test('required scalar values differ from fields with source-declared defaults', () => {
  assert.ok(codes(query([element('real', 'LiteralReal')])).includes('native-required-scalar'));
  assert.deepEqual(codes(query([element('int', 'LiteralInteger')])), []);
  assert.ok(codes(query([element('text', 'LiteralString', { value: ['one', 'two'] })])).includes('native-property-cardinality'));
});

test('enumeration literals are case sensitive and unknown fields are diagnosed separately', () => {
  const invalid = query([element('part', 'Property', { aggregation: ['Composite'] })]).inspect();
  assert.equal(invalid.status, 'invalid');
  assert.ok(invalid.diagnostics.some(({ code }) => code === 'native-enumeration-literal'));
  const unknown = query([element('class', 'Class', { presentation: ['note'] })]).inspect();
  assert.equal(unknown.status, 'unsupported');
  assert.ok(unknown.diagnostics.some(({ code }) => code === 'unknown-native-property'));
});

test('comparison uses resolved identities and the native ordered flag', () => {
  const index = query([
    element('first', 'Comment', { annotatedElement: [{ ref: 'a' }, identity('b')] }),
    element('second', 'Comment', { annotatedElement: [{ ref: 'b' }, identity('a')] }),
    element('a', 'Class'), element('b', 'Class'),
  ]);
  assert.equal(index.equivalentStoredValues(identity('first'), identity('second'), 'annotatedElement'), true);
  const duplicate = query([
    element('comment', 'Comment', { annotatedElement: [{ ref: 'a' }, identity('a')] }),
    element('a', 'Class'),
  ]);
  assert.ok(codes(duplicate).includes('native-property-unique'));
});

test('real uniqueness uses exact decimal equality without exponential expansion', () => {
  const duplicate = query([element('real', 'LiteralReal', { value: [
    { real: '10e99999999999999999999' }, { real: '1e100000000000000000000' },
  ] })]);
  assert.ok(codes(duplicate).includes('native-property-unique'));
});
