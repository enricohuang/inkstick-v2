import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeOclIndex, NativeReferenceRelations } from '@inkstick/core';

const read = name => readFile(new URL(`../examples/semantic/${name}`, import.meta.url), 'utf8');
const [model, source, returns] = await Promise.all([
  read('parcel-method.model.json').then(JSON.parse), read('sorter-active.ocl.json'), read('returns-includes.model.json').then(JSON.parse),
]);
const sorter = { ref: 'Sorter', resource: model.resources[0].uri };
const ast = expression => ({ format: 'inkstick.ocl-expression', version: 1, oclVersion: '2.3.1', expression });
const self = { kind: 'self' };
const literal = value => ({ kind: 'literal', value });
const boolean = value => literal({ kind: 'boolean', value });
const integer = value => literal({ kind: 'integer', value });
const string = value => literal({ kind: 'string', value });
const nil = literal({ kind: 'null' });
const invalid = literal({ kind: 'invalid', reason: 'witness' });
const type = name => literal({ kind: 'type', domain: 'metamodel', name });
const call = (source, operation, args = [], navigation = 'dot') => ({ kind: 'call', source, operation, arguments: args, navigation });
const collection = (collectionKind, items) => ({ kind: 'collection', collectionKind, items });
const variable = name => ({ kind: 'variable', name });
const property = (source, property) => ({ kind: 'property', source, property });
const index = new NativeOclIndex(model);
const evalValue = (expression, ref = sorter) => {
  const result = index.evaluate(ast(expression), ref);
  assert.equal(result.status, 'evaluated', JSON.stringify(result.diagnostics));
  return result.value;
};

test('native conditional navigation uses the UML property default in both editions', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const standard = new NativeOclIndex({ ...model, umlVersion }).evaluate(source, sorter);
    assert.deepEqual(standard.value, { kind: 'string', value: 'passive' });
    const active = structuredClone(model);
    active.umlVersion = umlVersion;
    active.resources[0].elements[0].properties.isActive = [true];
    assert.deepEqual(new NativeOclIndex(active).evaluate(source, sorter).value, { kind: 'string', value: 'active' });
  }
});

test('determining Boolean values mask null and invalid where the OCL operation permits it', () => {
  for (const undefinedValue of [nil, invalid]) {
    assert.deepEqual(evalValue(call(boolean(false), 'and', [undefinedValue])), { kind: 'boolean', value: false });
    assert.deepEqual(evalValue(call(boolean(true), 'or', [undefinedValue])), { kind: 'boolean', value: true });
    assert.deepEqual(evalValue(call(boolean(false), 'implies', [undefinedValue])), { kind: 'boolean', value: true });
    assert.equal(evalValue(call(boolean(true), 'and', [undefinedValue])).kind, 'invalid');
  }
});

test('precise integer equality and ordering use decimal atoms and null equality is explicit', () => {
  assert.deepEqual(evalValue(call(integer('9007199254740993'), '>', [integer('9007199254740992')])), { kind: 'boolean', value: true });
  assert.deepEqual(evalValue(call(integer('+0009007199254740993'), '=', [integer('9007199254740993')])), { kind: 'boolean', value: true });
  assert.deepEqual(evalValue(call(nil, '=', [nil])), { kind: 'boolean', value: true });
  assert.equal(evalValue(call(invalid, '=', [invalid])).kind, 'invalid');
});

test('set membership uses exact semantic values while bag and sequence retain occurrences', () => {
  const items = [integer('1'), integer('+01'), nil];
  for (const [kind, count] of [['Set', 2], ['OrderedSet', 2], ['Sequence', 3], ['Bag', 3]]) {
    const result = evalValue(collection(kind, items));
    assert.equal(result.collectionKind, kind);
    assert.equal(result.elements.length, count);
  }
  assert.equal(evalValue(collection('Bag', [nil, invalid])).kind, 'invalid');
});

test('casts limit visible properties while preserving object identity and dynamic type', () => {
  const projected = call(self, 'oclAsType', [type('Classifier')]);
  assert.equal(evalValue(call(projected, '=', [self])).value, true);
  assert.equal(evalValue(call(projected, 'oclType')).name, 'Class');
  assert.equal(evalValue(call(self, 'oclIsKindOf', [type('Classifier')])).value, true);
  assert.equal(evalValue(call(self, 'oclIsTypeOf', [type('Classifier')])).value, false);
  assert.equal(evalValue(property(projected, 'isActive')).kind, 'invalid');
});

test('lexical binding and the selected branch determine conditional evaluation', () => {
  const expression = { kind: 'let', name: '__proto__', value: string('answer'), in: {
    kind: 'if', condition: boolean(true), then: variable('__proto__'), else: call(self, 'unavailableOperation'),
  } };
  assert.deepEqual(evalValue(expression), { kind: 'string', value: 'answer' });
  assert.equal(evalValue({ ...expression.in, condition: nil, then: string('x'), else: string('y') }).kind, 'invalid');
});

test('loaded UseCase and Classifier queries are available as typed operations', () => {
  const useCases = new NativeOclIndex(returns);
  const context = { ref: 'ReturnItem', resource: returns.resources[0].uri };
  const closure = useCases.evaluate(ast(call(self, 'allIncludedUseCases')), context);
  assert.deepEqual(closure.value.elements.map(item => item.identity.ref), ['ConfirmReceipt', 'IssueRefund', 'FindOrder']);
  const extent = evalValue(call(type('Class'), 'allInstances'));
  assert.ok(extent.elements.some(item => item.identity.ref === 'Sorter'));
});

test('collect from an ordered set preserves order and repeated values', () => {
  const expression = { kind: 'iterator', operation: 'collect', source: collection('OrderedSet', [integer('1'), integer('2')]), variable: 'n', body: nil };
  assert.deepEqual(evalValue(expression), { kind: 'collection', collectionKind: 'Sequence', elements: [{ kind: 'null' }, { kind: 'null' }], orderKnown: true });
});

test('unsupported operations, malformed inputs and semantic invalid values stay distinct', () => {
  assert.equal(index.evaluate('invalid json', sorter).status, 'rejected');
  assert.equal(index.evaluate(ast(call(self, 'arbitraryBody')), sorter).status, 'inconclusive');
  assert.equal(evalValue(property(nil, 'name')).kind, 'invalid');
});

test('evaluation has bounded work and stable step counts for warm and cold indexes', () => {
  const expression = ast(call(self, 'allParents'));
  const relations = new NativeReferenceRelations(model);
  const fresh = new NativeOclIndex(relations);
  const first = fresh.evaluate(expression, sorter);
  assert.equal(first.status, 'evaluated');
  assert.deepEqual(fresh.evaluate(expression, sorter), first);
  const short = new NativeOclIndex(relations, { maxSteps: 1 }).evaluate(expression, sorter);
  assert.equal(short.status, 'inconclusive');
  assert.ok(short.diagnostics.some(issue => issue.code.includes('budget-exhausted')));
});
