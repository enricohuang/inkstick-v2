import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diagramDataValue, diagramElementRecord, diagramPropertyKey, parseUmlDiagramJson,
  SemanticDataError, serializeUmlDiagramJson, uml251DiagramCatalogProfile,
} from '@inkstick/core';
import { boundedLibraryDiagram } from '../examples/semantic/diagram-bounds.mjs';

const uml = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const di = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const dc = 'http://www.omg.org/spec/DD/20131001/DC.xmi';
const boundsKey = di + '#Shape-bounds';
const shape = model => model.resources[0].elements.find(({ id }) => id === 'BookShape');
const invalid = (code, path) => error => {
  assert(error instanceof SemanticDataError);
  assert(error.diagnostics.some(issue => issue.code === code && issue.path === path), JSON.stringify(error.diagnostics));
  return true;
};

test('diagram JSON round-trips the shared resource and exact semantic identity', () => {
  const document = boundedLibraryDiagram();
  assert.equal(document.profile, uml251DiagramCatalogProfile);
  assert.equal(document.model.resources[0].uri, document.resources[0].uri);
  assert.deepEqual(shape(document).properties[uml + '#UMLDiagramElement-modelElement'], [{ ref: 'Book' }]);
  assert.deepEqual(parseUmlDiagramJson(serializeUmlDiagramJson(document)), document);
  assert(Object.isFrozen(document.resources[0].elements));
});

test('Bounds data and inherited shape properties use exact declaring URIs', () => {
  const bounds = shape(boundedLibraryDiagram()).properties[boundsKey][0];
  assert.deepEqual(bounds.datatype, { source: dc, ref: 'Bounds' });
  assert.deepEqual(bounds.properties[dc + '#Bounds-width'], [{ real: '140' }]);
  assert(Object.isFrozen(bounds.properties));
});

test('ambiguous property names require a qualified property selector', () => {
  assert.throws(
    () => diagramElementRecord('Shape', 'UMLClassDiagram', { ownedElement: [] }),
    invalid('diagram-property-name-ambiguous', '/properties/ownedElement'),
  );
  const owns = diagramPropertyKey({ source: uml, ref: 'UMLDiagramElement-ownedElement' });
  const diagram = diagramElementRecord('Shape', 'UMLClassDiagram', { [owns]: [{ ref: 'Child' }] });
  assert.deepEqual(diagram.properties[owns], [{ ref: 'Child' }]);
});

test('helper aliases cannot select the same inherited field twice', () => {
  const bounds = diagramDataValue('Bounds');
  assert.throws(
    () => diagramElementRecord('Shape', 'UMLShape', { bounds: [bounds], [boundsKey]: [bounds] }),
    invalid('duplicate-diagram-property', '/properties/http:~1~1www.omg.org~1spec~1DD~120131001~1DI.xmi#Shape-bounds'),
  );
});

test('model and diagram IDs share a resource scope while other resources may reuse IDs', () => {
  const document = structuredClone(boundedLibraryDiagram());
  const same = { ...shape(document), id: 'Book' };
  document.resources.push({ uri: 'urn:example:different-resource', elements: [same] });
  assert.equal(parseUmlDiagramJson(document).resources.length, 2);
  document.resources[0].elements.push(same);
  assert.throws(() => parseUmlDiagramJson(document), invalid('duplicate-diagram-identity', '/resources/0/elements/2/id'));
});

test('canonical diagram admission rejects wrong editions and profile versions', () => {
  const document = boundedLibraryDiagram();
  assert.throws(
    () => parseUmlDiagramJson({ ...document, model: { ...document.model, umlVersion: '2.5' } }),
    invalid('diagram-model-version-unavailable', '/model/umlVersion'),
  );
  assert.throws(
    () => parseUmlDiagramJson({ ...document, profile: 'other-diagram-profile' }),
    invalid('diagram-profile-unavailable', '/profile'),
  );
});

test('nested native errors keep their path and JSON syntax errors keep their source', () => {
  const document = structuredClone(boundedLibraryDiagram());
  document.model.resources[0].elements[1].properties.name = 42;
  assert.throws(() => parseUmlDiagramJson(document), invalid(
    'resource-json-shape', '/model/resources/0/elements/1/properties/name',
  ));
  assert.throws(() => parseUmlDiagramJson('{\n  "model": !\n}', { sourceName: 'library.json' }), error => {
    assert(error instanceof SemanticDataError);
    const issue = error.diagnostics.find(diagnostic => diagnostic.code === 'json-syntax');
    assert(issue, JSON.stringify(error.diagnostics));
    assert.equal(issue.source.name, 'library.json');
    assert.equal(issue.source.line, 2);
    return true;
  });
});
