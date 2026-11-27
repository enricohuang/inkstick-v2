import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativePrimitiveTypeIndex, SemanticDataError, nativePrimitiveTypeNames, nativePrimitiveTypesLibrary, parseUmlModelJson } from '@inkstick/core';

function model(umlVersion, ...resources) {
  return parseUmlModelJson({ format: 'inkstick.uml-model', version: 1, umlVersion, resources });
}

test('native built-in identity uses the selected OMG release pin and is immutable', () => {
  for (const version of ['2.5', '2.5.1']) {
    const library = nativePrimitiveTypesLibrary(version);
    const index = new NativePrimitiveTypeIndex(model(version, library.resource));
    assert.deepEqual(Object.keys(library.types), nativePrimitiveTypeNames);
    assert.equal(library.fullPrimitiveLibraryConformance, false);
    assert.throws(() => { library.types.String.ref = 'wrong'; }, TypeError);
    assert.equal(index.lookup(library.types.UnlimitedNatural).kind, 'unlimitedNatural');
    assert.equal(index.lookup(library.types.Real).source.url, library.source.url);
  }
  assert.notEqual(nativePrimitiveTypesLibrary('2.5').resource.uri, nativePrimitiveTypesLibrary('2.5.1').resource.uri);
});

test('an unrelated model or a different PrimitiveTypes edition has no native binding', () => {
  const library = nativePrimitiveTypesLibrary();
  const unrelated = { ...library.resource, uri: 'urn:example:primitive-lookalike' };
  const old = nativePrimitiveTypesLibrary('2.5');
  const index = new NativePrimitiveTypeIndex(model('2.5.1', library.resource, unrelated, old.resource));
  assert.equal(index.lookup({ resource: unrelated.uri, ref: 'String' }), undefined);
  assert.equal(index.lookup(old.types.Boolean), undefined);
  assert.equal(index.lookup(library.types.String).kind, 'string');
});

test('the HTTPS pin is accepted and a detached catalog element is unbound', () => {
  const library = nativePrimitiveTypesLibrary();
  const resource = structuredClone(library.resource);
  resource.uri = library.source.url;
  resource.elements[0].properties.packagedElement = resource.elements[0].properties.packagedElement.filter(ref => ref.ref !== 'Boolean');
  const index = new NativePrimitiveTypeIndex(model('2.5.1', resource));
  assert.equal(index.lookup({ resource: resource.uri, ref: 'Boolean' }), undefined);
  assert.equal(index.lookup({ resource: resource.uri, ref: 'Integer' }).kind, 'integer');
});

test('an unresolved primitive reference preserves native reference diagnostics', () => {
  const library = nativePrimitiveTypesLibrary();
  const index = new NativePrimitiveTypeIndex(model('2.5.1', library.resource));
  assert.throws(() => index.lookup({ resource: library.resource.uri, ref: 'Missing' }), SemanticDataError);
});
