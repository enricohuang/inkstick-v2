import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUmlDiagramXmiBindings, SemanticDataError, UmlDiagramXmiBindingIndex, umlDiagramXmiBindingProfile,
} from '@inkstick/core';

const uml = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const di = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const dc = 'http://www.omg.org/spec/DD/20131001/DC.xmi';
const model = 'http://www.omg.org/spec/UML/20161101/UML.xmi';
const oldModel = 'http://www.omg.org/spec/UML/20131001/UML.xmi';
const id = (source, ref) => ({ source, ref });
const issue = code => error => error instanceof SemanticDataError && error.diagnostics[0].code === code;

test('selected XMI namespaces preserve dated package identities and distinct prefixes', () => {
  const report = getUmlDiagramXmiBindings();
  assert.equal(report.profile, umlDiagramXmiBindingProfile);
  assert.equal(report.namespaces.length, 7);
  assert.equal(new Set(report.namespaces.map(({ prefix }) => prefix)).size, 7);
  assert.deepEqual(report.namespaces.filter(({ source }) => [uml, di, dc].includes(source)).map(({ prefix, namespace }) => [prefix, namespace]), [
    ['umldi', 'http://www.omg.org/spec/UML/20161101/UMLDI'],
    ['di', 'http://www.omg.org/spec/DD/20131001/DI'],
    ['dc', 'http://www.omg.org/spec/DD/20131001/DC'],
  ]);
  assert(Object.isFrozen(report.namespaces));
});

test('expanded classifier names resolve exact sources independently of lexical prefixes', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  for (const source of [model, oldModel]) {
    const name = bindings.classifierName(id(source, 'Class'));
    assert.deepEqual(bindings.resolveClassifier(name.namespace, 'Class'), id(source, 'Class'));
  }
  const shape = bindings.classifierName('UMLShape');
  assert.equal(shape.qname, 'umldi:UMLShape');
  assert.throws(() => bindings.resolveClassifier(uml, 'UMLShape'), issue('diagram-xmi-namespace-unavailable'));
});

test('inline DC datatypes and UMLDI objects carry different wire identity contracts', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  assert.equal(bindings.classifierName(id(dc, 'Bounds')).objectIdentity, false);
  assert.equal(bindings.classifierName('UMLShape').objectIdentity, true);
  assert.equal(bindings.feature('UMLShape', id(di, 'Shape-bounds')).valueKind, 'structured-data');
  assert.equal(bindings.feature('UMLEdge', id(uml, 'UMLEdge-source')).valueKind, 'reference');
});

test('native schemaType tags bind exact values such as UML Real', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  const size = bindings.feature('UMLStyle', id(uml, 'UMLStyle-fontSize'));
  assert.equal(size.valueKind, 'primitive');
  assert.equal(size.schemaType, 'http://www.w3.org/2001/XMLSchema#double');
});

test('the default serializer suppresses derived properties explicitly', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  const name = bindings.feature('UMLClassDiagram', id(model, 'NamedElement-qualifiedName'));
  assert.equal(name.suppression, 'derived-default');
  assert.equal(name.serialized, false);
  assert.throws(() => bindings.resolveFeature('UMLClassDiagram', 'qualifiedName'), issue('diagram-xmi-feature-name-unavailable'));
});

test('colliding short names preserve both native declarations and reject ambiguous XML', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  const report = bindings.inspect();
  const clash = report.collisions.find(({ classifier, name }) => classifier.ref === 'UMLClassDiagram' && name === 'name');
  assert.deepEqual(clash.properties, [id(di, 'Diagram-name'), id(model, 'NamedElement-name')]);
  assert.throws(() => bindings.resolveFeature('UMLClassDiagram', 'name'), issue('diagram-xmi-feature-name-ambiguous'));
  assert.throws(() => bindings.feature('UMLClassDiagram', id(di, 'Diagram-name')), issue('diagram-xmi-feature-name-ambiguous'));
  assert.equal(report.xmlIoImplemented, false);
});

test('redefined fields and qualified canonical names cannot be used as default XML aliases', () => {
  const bindings = new UmlDiagramXmiBindingIndex();
  assert.throws(() => bindings.feature('UMLEdge', id(di, 'Edge-source')), issue('diagram-xmi-feature-not-applicable'));
  assert.throws(() => bindings.resolveFeature('UMLEdge', uml + '#UMLEdge-source'), issue('diagram-xmi-feature-name-unavailable'));
});

test('default binding reports validate exact profiles and do not publish a partial budget result', () => {
  assert.throws(() => new UmlDiagramXmiBindingIndex({ profile: 'other-xmi' }), issue('diagram-xmi-profile-unavailable'));
  assert.throws(() => getUmlDiagramXmiBindings({ maxSteps: 20 }), issue('diagram-xmi-binding-budget-exhausted'));
});
