import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diagramElementRecord, inspectUmlDiagramDocument, inspectUmlDiagramRules,
  SemanticDataError, UmlDiagramIndex, UmlDiagramRepository,
} from '@inkstick/core';
import { libraryTopology } from '../examples/semantic/diagram-library-topology.mjs';

const umlDi = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const role = ref => umlDi + '#' + ref;
const uri = 'urn:example:library-diagram';
const id = (ref, resource = uri) => ({ ref, resource });
const refs = (...ids) => ids.map(ref => ({ ref }));
const copy = () => structuredClone(libraryTopology());
const element = (doc, ref) => doc.resources[0].elements.find(({ id }) => id === ref);
const properties = (doc, ref) => element(doc, ref).properties;
const diagCodes = result => result.diagnostics.map(({ code }) => code);
const throwsCode = code => error => error instanceof SemanticDataError && diagCodes(error).includes(code);

test('diagram topology projects ordered occurrences, distinct semantic IDs and exact geometry', () => {
  const index = new UmlDiagramIndex(libraryTopology());
  const view = index.projectBindings(id('LibraryClassView'));
  assert.deepEqual(view.occurrences.map(entry => entry.element.ref), [
    'LibraryClassView', 'BookShape', 'LoanShape', 'Links',
  ]);
  const book = view.occurrences[1];
  assert.deepEqual(book.parent, id('LibraryClassView'));
  assert.deepEqual(book.models.map(({ element }) => element), [id('Book')]);
  assert.notEqual(book.models[0].metaclass.source, book.metaclass.source);
  assert.equal(book.bounds.datatype.ref, 'Bounds');
  const waypoints = view.occurrences[3].waypoints;
  assert.equal(waypoints.length, 2);
  assert.deepEqual(waypoints[0], waypoints[1]);
  assert.deepEqual(index.ownerOf(id('Book')), id('Library'));
  assert(Object.isFrozen(view.occurrences));
});

test('composite placement and opposite facts stay distinct from semantic model binding', () => {
  const index = new UmlDiagramIndex(libraryTopology());
  assert.deepEqual(index.referenceSet(id('Links'), 'source'), [id('BookShape')]);
  assert.deepEqual(index.referenceSet(id('Links'), 'target'), [id('LoanShape')]);
  assert.deepEqual(index.referenceSet(id('BookShape'), 'owningElement'), [id('LibraryClassView')]);
  assert.deepEqual(index.referenceSet(id('BookShape'), 'modelElement'), [id('Book')]);
});

test('inverse edge facts can establish a missing required endpoint', () => {
  const doc = copy();
  delete properties(doc, 'Links')[role('UMLEdge-source')];
  properties(doc, 'BookShape')[role('A_UMLEdge_source_sourceEdge-sourceEdge')] = refs('Links');
  const index = new UmlDiagramIndex(doc);
  index.assertStoredFacets();
  assert.deepEqual(index.referenceSet(id('Links'), 'source'), [id('BookShape')]);
});

test('inverse membership preserves uncertainty about unstored stacking order', () => {
  const doc = copy();
  delete properties(doc, 'LibraryClassView')[role('UMLDiagramElement-ownedElement')];
  for (const ref of ['BookShape', 'LoanShape', 'Links']) {
    properties(doc, ref)[role('UMLDiagramElement-owningElement')] = refs('LibraryClassView');
  }
  const result = inspectUmlDiagramDocument(doc);
  assert.equal(result.status, 'inconclusive');
  assert(diagCodes(result).includes('diagram-reference-order-inconclusive'));
  assert.equal(result.views, undefined);
});

test('qualified references distinguish equal semantic IDs in different resources', () => {
  const doc = copy();
  const other = 'urn:example:other-library';
  doc.model.resources.push({
    uri: other, elements: [{ id: 'Book', metaclass: 'Class', properties: { name: ['Other book'] } }],
  });
  properties(doc, 'BookShape')[role('UMLDiagramElement-modelElement')] = [id('Book', other)];
  const result = inspectUmlDiagramDocument(doc);
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.views[0].occurrences[1].models[0].element, id('Book', other));
});

test('endpoint typing and dangling bindings return separate located diagnostics', () => {
  const doc = copy();
  properties(doc, 'Links')[role('UMLEdge-source')] = refs('Book');
  properties(doc, 'LoanShape')[role('UMLDiagramElement-modelElement')] = refs('UnlistedLoan');
  const result = inspectUmlDiagramDocument(doc);
  assert.equal(result.status, 'rejected');
  assert(result.diagnostics.some(({ code, elementId }) => code === 'diagram-reference-type' && elementId === 'Links'));
  assert(result.diagnostics.some(({ code, elementId }) => code === 'diagram-reference-unresolved' && elementId === 'LoanShape'));
});

test('composite ownership rejects cycles and children asserted by two owners', () => {
  const shared = copy();
  properties(shared, 'LoanShape')[role('UMLDiagramElement-ownedElement')] = refs('BookShape');
  assert(diagCodes(inspectUmlDiagramDocument(shared)).includes('diagram-multiple-composite-owners'));
  const cycle = copy();
  properties(cycle, 'BookShape')[role('UMLDiagramElement-ownedElement')] = refs('LibraryClassView');
  assert(diagCodes(inspectUmlDiagramDocument(cycle)).includes('diagram-composite-cycle'));
});

test('stored inverses are assertions and contradictions retain their source property', () => {
  const doc = copy();
  properties(doc, 'BookShape')[role('UMLDiagramElement-owningElement')] = [];
  const issues = inspectUmlDiagramDocument(doc).diagnostics;
  assert(issues.some(({ code, path, elementId }) =>
    code === 'diagram-reference-assertion-conflict' && path.endsWith('#UMLDiagramElement-owningElement') && elementId === 'BookShape'));
});

test('style resolution applies precedence per property and retains the origin', () => {
  const doc = copy();
  properties(doc, 'BookShape')[role('UMLDiagramElement-localStyle')] = refs('BookLocal');
  properties(doc, 'BookShape')[role('UMLDiagramElement-sharedStyle')] = refs('BookShared');
  doc.resources[0].elements.push(
    diagramElementRecord('BookLocal', 'UMLStyle', { fontSize: [{ real: '18' }] }),
    diagramElementRecord('BookShared', 'UMLStyle', { fontName: ['Shared Serif'], fontSize: [{ real: '30' }] }),
  );
  const index = new UmlDiagramIndex(doc);
  index.assertStoredFacets();
  const style = index.effectiveStyle(id('BookShape'));
  assert.deepEqual(style.fontSize, {
    value: { real: '18' }, style: id('BookLocal'), element: id('BookShape'), via: 'local',
  });
  assert.equal(style.fontName.via, 'shared');
  assert.equal(style.fontName.value, 'Shared Serif');
  assert.equal(index.effectiveStyle(id('LoanShape')).fontName.via, 'owner');
});

test('optional rule checks report source-bound failures and preserve the unchecked view', () => {
  const doc = copy();
  properties(doc, 'LibraryClassView')[role('UMLDiagram-isFrame')] = [true];
  assert.equal(inspectUmlDiagramDocument(doc).status, 'partial');
  const checked = inspectUmlDiagramDocument(doc, { checkRules: true });
  assert.equal(checked.status, 'rejected');
  const check = checked.ruleChecks.checks.find(({ rule }) => rule.ref === 'UMLDiagram-no-frame-no-heading');
  assert.equal(check.status, 'violated');
  assert.equal(check.source.owner, 'UMLDiagram');
  assert.equal(check.source.specifications[0].bodies[0].sha256.length, 64);
  assert.equal(inspectUmlDiagramRules(libraryTopology()).status, 'pass-facet');
});

test('shared diagram limits fail without returning a partial projection', () => {
  for (const options of [{ maxSteps: 1 }, { maxFacts: 1 }]) {
    const result = inspectUmlDiagramDocument(libraryTopology(), options);
    assert.equal(result.status, 'inconclusive');
    assert.equal(result.views, undefined);
    assert.equal(result.diagnostics.length, 1);
  }
});

test('rule-aware revision replacement is atomic for failing and stale edits', () => {
  const repository = new UmlDiagramRepository(libraryTopology(), { checkRules: true });
  const invalid = copy();
  properties(invalid, 'LibraryClassView')[role('UMLDiagram-isFrame')] = [true];
  const snapshot = repository.snapshot();
  assert.throws(() => repository.replace(invalid, 0), throwsCode('UMLDiagram-no-frame-no-heading'));
  assert.equal(repository.revision, 0);
  assert.equal(repository.snapshot(), snapshot);
  const valid = copy();
  properties(valid, 'ViewStyle')[role('UMLStyle-fontName')] = ['Book Sans'];
  assert.equal(repository.replace(valid, 0).resources[0].elements.length, 5);
  assert.equal(repository.revision, 1);
  assert.throws(() => repository.replace(snapshot, 0), throwsCode('diagram-revision-conflict'));
  assert.equal(repository.index().effectiveStyle(id('BookShape')).fontName.value, 'Book Sans');
});
