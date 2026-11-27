import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUml22SourceCatalog, getUmlMetamodelCatalog, implementedMetamodelReleases,
  MetamodelSourceGraphError, uml22SourceCatalogProfile,
} from '@inkstick/core';

const base = 'https://www.omg.org/spec/UML/20080501/';
const infra = base + 'Infrastructure.xmi';
const superstructure = base + 'Superstructure.xmi';
const source = getUml22SourceCatalog();
const ref = (id, document = infra) => ({ source: document, ref: id });
const fails = code => error => error instanceof MetamodelSourceGraphError && error.code === code;

test('the dated catalog retains separate delivery URLs and logical source URIs', () => {
  assert.equal(source.profile, uml22SourceCatalogProfile);
  assert.equal(source.sources.find(item => item.documentUri === infra).url, superstructure);
  assert.equal(source.sources.find(item => item.documentUri === superstructure).url, infra);
  assert.equal(source.definition(ref('Core-Basic-Class')).definition.facts.name, 'Class');
  assert.equal(source.definition(ref('Classes-Kernel-Class', superstructure)).definition.facts.name, 'Class');
});

test('document roots and model levels stay qualified even with equal local IDs', () => {
  assert.equal(source.sources.length, 7);
  const roots = source.sources.map(item => source.definition(ref('_0', item.documentUri)).identity.source);
  assert.equal(new Set(roots).size, 7);
  assert.deepEqual(source.levels.map(item => item.level), ['L0', 'L1', 'L2', 'L3', 'LM']);
  assert.ok(source.levels.every(level => roots.includes(level.root.source)));
});

test('the CMOF catalog reports inherited declarations, bounds and exact lexical defaults', () => {
  assert.deepEqual(source.directParents(ref('Core-Basic-Class')), [ref('Core-Basic-Type')]);
  assert.equal(source.properties(ref('Core-Basic-Class')).find(item => item.name === 'name').identity.ref,
    'Core-Basic-NamedElement-name');
  const own = source.propertyById(ref('Core-Basic-Class-ownedAttribute'));
  assert.deepEqual([own.lower, own.upper, own.composite, own.ordered], [0, '*', true, true]);
  const read = source.propertyById(ref('Core-Abstractions-Changeabilities-StructuralFeature-isReadOnly'));
  assert.equal(read.declaredDefault.kind, 'cmof-lexical-default');
  assert.equal(read.declaredDefault.value, 'false');
});

test('merge and import facts retain both exact native dependency roles', () => {
  assert.equal(source.dependencies.filter(item => item.kind === 'merge').length, 95);
  assert.equal(source.dependencies.filter(item => item.kind === 'import').length, 81);
  for (const item of source.dependencies) {
    assert.equal(source.definition(item.receiver).definition.kind, 'Package');
    assert.equal(source.definition(item.target).definition.kind, 'Package');
  }
});

test('an unqualified name or unknown source is diagnosed without choosing a declaration', () => {
  assert.throws(() => source.metaclass('Class'), fails('unknown-definition'));
  assert.throws(() => source.definition(ref('Core-Basic-Class', 'urn:example:unknown-source')), fails('unknown-source'));
  assert.throws(() => getUml22SourceCatalog({ profile: 'different' }), fails('unsupported-profile'));
});

test('bounded source reflection and ordinary native release selection stay independent', () => {
  const bounded = getUml22SourceCatalog({ maxSteps: 1 });
  assert.throws(() => bounded.properties(ref('Core-Basic-Class')), fails('metadata-budget-exhausted'));
  assert.ok(Object.isFrozen(source.sources));
  assert.deepEqual(implementedMetamodelReleases, ['2.3', '2.4', '2.5', '2.5.1']);
  assert.throws(() => getUmlMetamodelCatalog('2.2'), error => error.code === 'unavailable-metamodel');
});
