import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUmlDiagramInterchangeCatalog, MetamodelSourceGraphError, uml251DiagramCatalogProfile,
} from '@inkstick/core';

const uml = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const di = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const dc = 'http://www.omg.org/spec/DD/20131001/DC.xmi';
const identity = (source, ref) => ({ source, ref });
const catalog = getUmlDiagramInterchangeCatalog();
const failsWith = code => error => error instanceof MetamodelSourceGraphError && error.code === code;

test('the diagram catalog exposes the pinned OMG source documents and reflection limits', () => {
  assert.equal(catalog.profile, uml251DiagramCatalogProfile);
  assert.equal(catalog.sources.length, 7);
  assert.deepEqual(
    catalog.sources.filter(({ name }) => ['UMLDI', 'DI', 'DC'].includes(name)).map(({ documentUri, sha256 }) => [documentUri, sha256]),
    [
      [uml, '5ac8d9414ccfdbca156fc33aeb45b5a36502c33fea391a0fa8bf7b8b1529124c'],
      [di, 'f421d673d13fcde22781b2f12a8887af98cf5970b9b910aca13d8b20f27812d4'],
      [dc, 'e6fc3b4aed32e8a9b07a4188c14f693fa3e52b01e25619d7741d3fcda7459066'],
    ],
  );
  assert.equal(catalog.capabilities.diagramStorage, false);
  assert.equal(catalog.capabilities.execution, false);
  assert(Object.isFrozen(catalog.sources));
  assert(catalog.diagramConstraints.some(({ ref, specifications }) => ref === 'Bounds-non_negative_size' && specifications[0].bodies[0].sha256.length === 64));
});

test('fragment names resolve only in the pinned source scope', () => {
  assert.deepEqual(catalog.definition('UMLShape').identity, identity(uml, 'UMLShape'));
  assert.deepEqual(catalog.definition(uml.replace('http:', 'https:') + '#UMLShape').identity, identity(uml, 'UMLShape'));
  assert.throws(() => catalog.definition('https://example.test/UMLDI.xmi#UMLShape'), failsWith('unknown-source'));
  assert.throws(() => getUmlDiagramInterchangeCatalog('uml-2.5-umldi-dd-1.1'), failsWith('unsupported-profile'));
});

test('qualified shape inheritance follows both UMLDI and DI into DC geometry', () => {
  assert.deepEqual(catalog.directParents('UMLShape'), [identity(di, 'Shape'), identity(uml, 'UMLDiagramElement')]);
  const bounds = catalog.property('UMLShape', 'bounds');
  assert.deepEqual(bounds.identity, identity(di, 'Shape-bounds'));
  assert.deepEqual(bounds.type, identity(dc, 'Bounds'));
  assert.deepEqual([bounds.lower, bounds.upper], [0, 1]);
  assert.deepEqual(catalog.properties(identity(dc, 'Bounds')).map(({ name }) => name), ['x', 'y', 'width', 'height']);
});

test('the edge endpoints retain the declarations they redefine', () => {
  for (const name of ['source', 'target']) {
    const end = catalog.property('UMLEdge', name);
    assert.deepEqual(end.identity, identity(uml, 'UMLEdge-' + name));
    assert.deepEqual(end.type, identity(uml, 'UMLDiagramElement'));
    assert.deepEqual(end.redefines, [identity(di, 'Edge-' + name)]);
  }
});

test('equal UML fragments keep their distinct dated metamodel identities', () => {
  const native = catalog.propertyById('UMLDiagramElement-modelElement').type;
  const base = catalog.propertyById(identity(di, 'DiagramElement-modelElement')).type;
  assert.deepEqual(native, identity('http://www.omg.org/spec/UML/20161101/UML.xmi', 'Element'));
  assert.deepEqual(base, identity('http://www.omg.org/spec/UML/20131001/UML.xmi', 'Element'));
  assert.equal(catalog.isSubtypeOf(native, base), false);
});

test('catalog traversal honors bounded work without returning partial inheritance', () => {
  const constrained = getUmlDiagramInterchangeCatalog(uml251DiagramCatalogProfile, { maxSteps: 1 });
  assert.throws(() => constrained.allParents('UMLShape'), failsWith('metadata-budget-exhausted'));
  assert.throws(() => getUmlDiagramInterchangeCatalog(uml251DiagramCatalogProfile, { maxSteps: -1 }), failsWith('invalid-budget'));
  assert(catalog.allParents('UMLShape').some(({ source, ref }) => source === di && ref === 'DiagramElement'));
});

test('abstract declarations remain visible and concrete diagram selection checks them', () => {
  assert.equal(catalog.requireConcreteMetaclass('UMLShape').definition.kind, 'Class');
  assert.equal(catalog.metaclass('UMLDiagram').definition.facts.isAbstract, 'true');
  assert.throws(() => catalog.requireConcreteMetaclass('UMLDiagram'), failsWith('abstract-metaclass'));
});
