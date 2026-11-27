import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getNativeStructuralPolicy, NativeOwnershipIndex, SemanticDataError } from '@inkstick/core';

const uri = 'urn:example:ownership';
const id = ref => ({ resource: uri, ref });
const element = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const model = (elements, umlVersion = '2.5.1') => ({
  format: 'inkstick.uml-model', version: 1, umlVersion, resources: [{ uri, elements }],
});
const reports = code => error => error instanceof SemanticDataError && error.diagnostics.some(entry => entry.code === code);

test('native ownership follows class properties for both pinned modern editions', () => {
  const elements = [
    element('inventory', 'Model', { packagedElement: [{ ref: 'item' }] }),
    element('item', 'Class', { ownedAttribute: [{ ref: 'stock' }] }),
    element('stock', 'Property', { name: ['stock'] }),
  ];
  for (const release of ['2.5', '2.5.1']) {
    const index = new NativeOwnershipIndex(model(elements, release));
    assert.deepEqual(index.allOwnedElements(id('inventory')), [id('item'), id('stock')]);
    assert.deepEqual(index.ownerOf({ ref: 'stock' }, uri), id('item'));
    assert.equal(index.ownerOf(id('inventory')), undefined);
    assert.deepEqual(getNativeStructuralPolicy(release).facets, ['ownership']);
  }
});

test('written inverse roles resolve the applicable composite end', () => {
  const index = new NativeOwnershipIndex(model([
    element('inventory', 'Model', { packagedElement: [{ ref: 'item' }] }),
    element('item', 'Class'),
    element('stock', 'Property', { class: [{ ref: 'item' }] }),
  ]));
  assert.deepEqual(index.ownerOf(id('stock')), id('item'));
  assert.deepEqual(index.ownedElements(id('item')), [id('stock')]);
});

test('native ownership refuses competing owners and cycles', () => {
  const first = element('first', 'Package', { packagedElement: [{ ref: 'item' }] });
  const second = element('second', 'Package', { packagedElement: [{ ref: 'item' }] });
  assert.throws(() => new NativeOwnershipIndex(model([first, second, element('item', 'Class')])), reports('multiple-semantic-owners'));
  first.properties.packagedElement = [{ ref: 'second' }];
  second.properties.packagedElement = [{ ref: 'first' }];
  assert.throws(() => new NativeOwnershipIndex(model([first, second])), reports('Element-not_own_self'));
});

test('native ownership checks required owners, compatible types and available policy', () => {
  assert.throws(() => new NativeOwnershipIndex(model([element('root', 'Class')])), reports('Element-has_owner'));
  const elements = [
    element('root', 'Package', { packagedElement: [{ ref: 'property' }] }),
    element('property', 'Property'),
  ];
  assert.throws(() => new NativeOwnershipIndex(model(elements)), reports('ownership-type-mismatch'));
  assert.throws(() => new NativeOwnershipIndex(model([], '2.4')), reports('ownership-policy-unavailable'));
});

test('derived unions remain assertions over native ownership', () => {
  const root = element('root', 'Package', {
    packagedElement: [{ ref: 'item' }], ownedElement: [{ ref: 'item' }],
  });
  const item = element('item', 'Class', { owner: [{ ref: 'root' }] });
  assert.deepEqual(new NativeOwnershipIndex(model([root, item])).ownedElements(id('root')), [id('item')]);
  delete item.properties.owner;
  root.properties.ownedElement = [];
  assert.throws(() => new NativeOwnershipIndex(model([root, item])), reports('derived-ownership-mismatch'));
});

test('transitive ownership traversal handles a long acyclic chain', () => {
  const count = 5000;
  const elements = Array.from({ length: count }, (_, index) => element(
    String(index), 'Package', index + 1 < count ? { packagedElement: [{ ref: String(index + 1) }] } : {},
  ));
  const descendants = new NativeOwnershipIndex(model(elements)).allOwnedElements(id('0'));
  assert.equal(descendants.length, count - 1);
  assert.deepEqual(descendants.at(-1), id(String(count - 1)));
});
