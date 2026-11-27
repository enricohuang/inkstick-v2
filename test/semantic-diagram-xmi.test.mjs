import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exportUmlDiagramXmi, importUmlDiagramXmi, inspectUmlDiagramDocument, parseUmlDiagramJson,
  SemanticDataError, umlDiagramXmiProfile,
} from '@inkstick/core';
import { libraryInterchange } from '../examples/semantic/diagram-library-xmi.mjs';

const profile = umlDiagramXmiProfile;
const options = { profile };
const encode = (doc = libraryInterchange(), overrides = {}) => exportUmlDiagramXmi(doc, { ...options, ...overrides });
const primary = ({ profile, resources }) => ({ profile, resources: structuredClone(resources) });
const diagramField = name => 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi#' + name;
const throwsCode = (code, witness = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code && witness(item));

test('combined configured XMI round-trips both partitions and keeps the two native names separate', () => {
  const document = libraryInterchange();
  const bundle = encode(document);
  const xml = bundle.resources[1].xml;
  assert.match(xml, /diagramName="Loan view"/);
  assert.match(xml, / name="Library catalogue"/);
  assert.deepEqual(importUmlDiagramXmi(bundle).document, parseUmlDiagramJson(document));
  assert.equal(bundle.capabilities.fullDiagramInterchangeConformance, false);
});

test('primary XML alone preserves cross-document model bindings, child order and repeated waypoints', () => {
  const decoded = importUmlDiagramXmi(primary(encode()));
  const report = inspectUmlDiagramDocument(decoded.document);
  assert.equal(report.status, 'partial');
  const occurrences = report.views[0].occurrences;
  assert.deepEqual(occurrences.map(({ element }) => element.ref), ['LibraryClassView', 'BookShape', 'LoanShape', 'Links']);
  assert.deepEqual(occurrences[1].models[0].element, { resource: 'urn:example:library-model', ref: 'Book' });
  assert.equal(occurrences[1].bounds.datatype.ref, 'Bounds');
  assert.equal(occurrences[3].waypoints.length, 2);
  assert(occurrences[3].waypoints.every(({ datatype }) => datatype.ref === 'Point'));
});

test('source prefixes are interchangeable while exact namespace URIs remain required', () => {
  const expected = primary(encode());
  const inputs = structuredClone(expected);
  for (const resource of inputs.resources) {
    resource.xml = resource.xml.replaceAll('xmlns:umldi=', 'xmlns:diagram=').replaceAll('umldi:', 'diagram:');
  }
  assert.deepEqual(importUmlDiagramXmi(inputs).document, importUmlDiagramXmi(expected).document);
  inputs.resources[1].xml = inputs.resources[1].xml.replace('http://www.omg.org/spec/UML/20161101/UMLDI',
    'https://example.test/other-diagrams');
  assert.throws(() => importUmlDiagramXmi(inputs), throwsCode('diagram-xmi-namespace-unavailable'));
});

test('arbitrary canonical identities are restored through an exact preservation map', () => {
  const model = libraryInterchange();
  model.model.resources[0].elements.find(({ id }) => id === 'Book').id = 'Book / volume';
  model.model.resources[0].elements[0].properties.packagedElement[0].ref = 'Book / volume';
  model.resources[0].elements[1].properties[diagramField('UMLDiagramElement-modelElement')][0].ref = 'Book / volume';
  const bundle = encode(model);
  const identity = bundle.preservation.resources[0].identities.find(({ id }) => id === 'Book / volume');
  assert.match(identity.xmlId, /^[A-Za-z_][A-Za-z0-9_.-]*$/);
  assert.deepEqual(importUmlDiagramXmi(bundle).document, parseUmlDiagramJson(model));
});

test('stored defaults and vacant collection markers survive the preservation round trip', () => {
  const doc = libraryInterchange();
  const book = doc.model.resources[0].elements.find(({ id }) => id === 'Book');
  book.properties.isAbstract = [false];
  book.properties.name = [];
  const bundle = encode(doc);
  assert(bundle.preservation.properties.some(({ owner, reason }) => owner.ref === 'Book' && reason === 'default'));
  assert.match(bundle.resources[0].xml, /<name xsi:nil="true"\/>/);
  const primaryBook = importUmlDiagramXmi(primary(bundle)).document.model.resources[0].elements.find(({ id }) => id === 'Book');
  const nameField = 'http://www.omg.org/spec/UML/20161101/UML.xmi#NamedElement-name';
  assert.deepEqual(primaryBook.properties[nameField], []);
  assert.deepEqual(importUmlDiagramXmi(bundle).document, parseUmlDiagramJson(doc));
});

test('explicit lossy export wraps a binary64 primary value with exact typed preservation', () => {
  const doc = libraryInterchange();
  const bounds = doc.resources[0].elements[1].properties['http://www.omg.org/spec/DD/20131001/DI.xmi#Shape-bounds'][0];
  const width = 'http://www.omg.org/spec/DD/20131001/DC.xmi#Bounds-width';
  bounds.properties[width] = [{ real: '140.1' }];
  assert.throws(() => encode(doc), throwsCode('diagram-real-binary64-loss'));
  const bundle = encode(doc, { lossMode: 'allow' });
  assert(bundle.diagnostics.some(({ code }) => code === 'diagram-real-binary64-approximation'));
  assert.deepEqual(importUmlDiagramXmi(bundle).document, parseUmlDiagramJson(doc));
  const primaryDoc = importUmlDiagramXmi(primary(bundle)).document;
  assert.notDeepEqual(primaryDoc, parseUmlDiagramJson(doc));
});

test('attached preservation fails closed when its source XML changes', () => {
  const bundle = structuredClone(encode());
  bundle.resources[1].xml = bundle.resources[1].xml.replace('Loan view', 'Changed view');
  assert.throws(() => importUmlDiagramXmi(bundle), throwsCode('diagram-xmi-preservation-source'));
});

test('passive XML extensions require an explicit preservation decision after a semantic edit', () => {
  const wire = primary(encode());
  wire.resources[1].xml = wire.resources[1].xml.replace('</xmi:XMI>',
    '<xmi:Extension extender="example"><note xmlns="urn:example:note">Retain this</note></xmi:Extension></xmi:XMI>');
  const loaded = importUmlDiagramXmi(wire);
  assert.equal(loaded.extensions.length, 1);
  const changed = structuredClone(loaded.document);
  changed.model.resources[0].elements.find(({ id }) => id === 'Book').properties.name = ['Revised title'];
  assert.throws(() => encode(changed, { extensions: loaded.extensions }), throwsCode('diagram-opaque-anchor-changed'));
  const retained = encode(changed, { extensions: loaded.extensions, extensionDecision: 'preserve' });
  assert(retained.resources[1].xml.includes('Retain this'));
  assert(retained.diagnostics.some(({ code }) => code === 'diagram-opaque-preserved'));
});

test('missing link documents fail with the physical diagram XML location', () => {
  const wire = primary(encode());
  const resource = wire.resources.pop();
  resource.sourceName = 'loan-view.xmi';
  wire.resources = [resource];
  assert.throws(() => importUmlDiagramXmi(wire),
    throwsCode('diagram-xmi-document-unavailable', ({ source }) => source.name === 'loan-view.xmi' && source.line > 1));
});

test('combined export honors object count and shared XML work limits', () => {
  assert.throws(() => encode(libraryInterchange(), { limits: { maxElements: 1 } }),
    throwsCode('xmi-model-element-limit'));
  assert.throws(() => encode(libraryInterchange(), { maxSteps: 1 }),
    error => error instanceof SemanticDataError && error.diagnostics[0].category === 'inconclusive');
});
