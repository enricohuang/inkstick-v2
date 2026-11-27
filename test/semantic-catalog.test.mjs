import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getUmlMetamodelCatalog, implementedMetamodelReleases, MetamodelCatalogError } from '@inkstick/core';

const hasCode = code => error => error instanceof MetamodelCatalogError && error.code === code;

test('each advertised metamodel release loads its exact pinned artifact sources', () => {
  assert.deepEqual(implementedMetamodelReleases, ['2.3', '2.4', '2.5', '2.5.1']);
  const urls = {
    '2.3': 'https://www.omg.org/spec/UML/20091011',
    '2.4': 'https://www.omg.org/spec/UML/20100901/UML.xmi',
    '2.5': 'https://www.omg.org/spec/UML/20131001/UML.xmi',
    '2.5.1': 'https://www.omg.org/spec/UML/20161101/UML.xmi',
  };
  for (const version of implementedMetamodelReleases) {
    const catalog = getUmlMetamodelCatalog(version);
    assert.equal(catalog.version, version);
    assert.equal(catalog.sources.find(({ name }) => name === 'UML').url, urls[version]);
    assert.ok(catalog.sources.every(({ sha256 }) => /^[a-f0-9]{64}$/.test(sha256)));
    assert.deepEqual(catalog.capabilities, {
      metadata: true, modelValidation: false, semanticInterpretation: false,
      modelInterchange: false, diagramInterchange: false, execution: false,
    });
  }
});

test('Class properties and roles follow the pinned inheritance graph', () => {
  const catalog = getUmlMetamodelCatalog('2.5.1');
  const property = catalog.property('Class', 'ownedAttribute');
  assert.equal(property.definition.id, 'Class-ownedAttribute');
  assert.deepEqual([property.typeReference, property.lower, property.upper, property.composite, property.ordered], [
    'Property', 0, '*', true, true,
  ]);
  assert.deepEqual(property.opposites, ['Property-class']);
  assert.ok(catalog.isSubtypeOf('Class', 'Element'));
  assert.equal(catalog.property('Class', 'name').definition.id, 'NamedElement-name');
  assert.throws(() => catalog.requireConcreteMetaclass('Element'), hasCode('abstract-metaclass'));
});

test('historical CMOF uses superclass attributes and its own default bounds', () => {
  const catalog = getUmlMetamodelCatalog('2.3');
  assert.deepEqual(catalog.directParents('Class'), ['BehavioredClassifier', 'EncapsulatedClassifier']);
  assert.equal(catalog.definitions().filter(record => record.kind === 'Generalization').length, 0);
  const name = catalog.property('NamedElement', 'name');
  assert.deepEqual([name.lower, name.upper, name.declaredDefault], [0, 1, undefined]);
  assert.ok(catalog.property('Class', 'ownedAttribute').composite);
});

test('duplicate artifact IDs remain distinct and cached results are deeply immutable', () => {
  const catalog = getUmlMetamodelCatalog('2.5.1');
  const duplicates = catalog.definitions('State-isConsistentWith');
  assert.ok(duplicates.length > 1);
  assert.equal(new Set(duplicates.map(record => record.sourcePath)).size, duplicates.length);
  assert.throws(() => catalog.definition('State-isConsistentWith'), hasCode('ambiguous-definition'));
  assert.ok(Object.isFrozen(duplicates));
  assert.ok(Object.isFrozen(duplicates[0]));
  assert.ok(Object.isFrozen(catalog.property('Class', 'ownedAttribute').definition.references));
  assert.equal(getUmlMetamodelCatalog('2.5.1'), catalog);
});

test('unknown and unavailable releases produce distinct typed diagnostics', () => {
  assert.throws(() => getUmlMetamodelCatalog('2.4.1'), hasCode('unavailable-metamodel'));
  assert.throws(() => getUmlMetamodelCatalog('2.6'), hasCode('unknown-uml-release'));
});
