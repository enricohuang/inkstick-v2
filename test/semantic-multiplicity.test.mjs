import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeMultiplicityIndex, SemanticDataError, parseUmlModelJson } from '@inkstick/core';

const uri = 'urn:example:inventory';
const key = id => ({ ref: id, resource: uri });
const local = id => [{ ref: id }];
const row = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const property = (id, properties) => row(id, 'Property', properties);
const integer = (id, value) => row(id, 'LiteralInteger', { value: [{ integer: value }] });
const natural = (id, value) => row(id, 'LiteralUnlimitedNatural', { value: [value === '*' ? { unlimited: '*' } : { integer: value }] });
const model = (elements, umlVersion = '2.5.1') => parseUmlModelJson({
  format: 'inkstick.uml-model', version: 1, umlVersion, resources: [{ uri, elements }],
});
const index = (...elements) => new NativeMultiplicityIndex(model(elements));
const hasIssue = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('native property and extension-end defaults are read from the declared release', () => {
  for (const version of ['2.5', '2.5.1']) {
    const query = new NativeMultiplicityIndex(model([property('items'), row('base', 'ExtensionEnd')], version));
    assert.deepEqual(query.multiplicity(key('items')), {
      lower: '1', upper: '1', isOrdered: false, isUnique: true, collectionKind: 'Set',
    });
    assert.equal(query.lowerBound(key('base')), '0');
    assert.equal(query.upperBound(key('base')), '1');
  }
  assert.throws(() => new NativeMultiplicityIndex(model([property('items')], '1.5')), hasIssue('multiplicity-policy-unavailable'));
});

test('a literal with an omitted scalar yields zero while an empty scalar array fails', () => {
  const query = index(
    property('unavailable', { lowerValue: local('zero'), upperValue: local('none') }),
    property('invalid', { lowerValue: local('empty') }),
    row('zero', 'LiteralInteger'), row('none', 'LiteralUnlimitedNatural'), row('empty', 'LiteralInteger', { value: [] }),
  );
  assert.equal(query.is(key('unavailable'), '+00', '00'), true);
  assert.equal(query.allowsCount(key('unavailable'), '0'), true);
  assert.equal(query.allowsCount(key('unavailable'), '1'), false);
  assert.equal(query.inspect(key('invalid')).diagnostics[0].path, '/resources/0/elements/4/properties/value');
});

test('finite bounds and counts preserve exact decimal values above the safe integer limit', () => {
  const lower = '90071992547409939';
  const upper = '90071992547409940';
  const query = index(property('stock', { lowerValue: local('threshold'), upperValue: local('capacity') }), integer('threshold', lower), natural('capacity', upper));
  assert.equal(query.allowsCount(key('stock'), '90071992547409938'), false);
  assert.equal(query.allowsCount(key('stock'), lower), true);
  assert.equal(query.allowsCount(key('stock'), upper), true);
  assert.equal(query.allowsCount(key('stock'), '90071992547409941'), false);
  assert.throws(() => query.allowsCount(key('stock'), '*'), hasIssue('nonnegative-count-required'));
});

test('inclusion and compatibility query the interval in opposite directions', () => {
  const query = index(property('catalog', { lowerValue: local('zero'), upperValue: local('many') }), property('sku'), integer('zero', '0'), natural('many', '*'));
  assert.equal(query.isMultivalued(key('catalog')), true);
  assert.equal(query.allowsCount(key('catalog'), '999999999999999999999'), true);
  assert.equal(query.includesMultiplicity(key('catalog'), key('sku')), true);
  assert.equal(query.includesMultiplicity(key('sku'), key('catalog')), false);
  assert.equal(query.compatibleWith(key('sku'), key('catalog')), true);
  assert.equal(query.compatibleWith(key('catalog'), key('sku')), false);
});

test('all ordered and unique flag combinations yield frozen collection metadata', () => {
  const query = index(property('set'), property('bag', { isUnique: [false] }),
    property('ordered', { isOrdered: [true] }), property('sequence', { isOrdered: [true], isUnique: [false] }));
  const results = ['set', 'bag', 'ordered', 'sequence'].map(id => query.multiplicity(key(id)));
  assert.deepEqual(results.map(result => result.collectionKind), ['Set', 'Bag', 'OrderedSet', 'Sequence']);
  assert.ok(results.every(Object.isFrozen));
});

test('a known bound stays independently available while an opaque expression is inconclusive', () => {
  const query = index(property('cart', { upperValue: local('runtime') }), property('ledger', { lowerValue: local('runtime'), upperValue: local('limit') }),
    natural('limit', '6'), row('runtime', 'OpaqueExpression', { language: ['JavaScript'], body: ['throw new Error("passive")'] }));
  assert.equal(query.lowerBound(key('cart')), '1');
  assert.equal(query.upperBound(key('ledger')), '6');
  assert.equal(query.inspect(key('cart')).status, 'inconclusive');
  assert.throws(() => query.multiplicity(key('ledger')), hasIssue('multiplicity-bound-inconclusive'));
});

test('invalid literal values and derived assertions keep their source identities', () => {
  const query = index(property('capacity', { lowerValue: local('minimum'), upperValue: local('one'), lower: [{ integer: '3' }] }),
    integer('minimum', '2'), natural('one', '1'), property('stock', { lowerValue: local('one') }));
  const result = query.inspect(key('capacity'));
  assert.equal(result.status, 'invalid');
  assert.deepEqual(result.diagnostics.map(({ code, resourceUri, elementId }) => [code, resourceUri, elementId]), [
    ['MultiplicityElement-upper_ge_lower', uri, 'capacity'], ['derived-multiplicity-mismatch', uri, 'capacity'],
  ]);
  assert.throws(() => query.multiplicity(key('stock')), hasIssue('MultiplicityElement-lower_is_integer'));
});

test('host work accounting propagates a single budget through lookups and bound queries', () => {
  let remaining = 2;
  const query = new NativeMultiplicityIndex(model([property('slot')]), {
    consumeWork() { if (remaining-- === 0) throw new Error('Host query budget exhausted'); },
  });
  assert.throws(() => query.lowerBound(key('slot')), /Host query budget exhausted/);
});
