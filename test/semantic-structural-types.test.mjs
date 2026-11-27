import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  parseNativeStructuralTypeOptions, projectNativeClassView, renderNativeClassView,
  SemanticDataError, validateModel,
} from '@inkstick/core';
import { libraryStructuralWorkspace } from '../examples/semantic/library-structural-types.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const showTypes = { showStructuralTypes: true, showOperations: true };
const project = (workspace = libraryStructuralWorkspace(), options = showTypes, view = 'storage-types') =>
  projectNativeClassView(workspace, view, options);
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);
const source = (workspace, id) => workspace.model.resources[0].elements.find(element => element.id === id);
const binding = (projection, ref) => projection.structuralTypes.find(item => item.element.ref === ref);
const glyph = (projection, ref) => projection.diagram.nodes.find(node =>
  node.id === binding(projection, ref).presentationId);

test('Enumeration literal order comes from the native ownedLiteral array', () => {
  const projection = project();
  const enumeration = binding(projection, 'LoanState');
  assert.equal(enumeration.keyword, 'enumeration');
  assert.deepEqual(enumeration.literals, [
    { element: libraryRef('Current'), memberKey: 'body.0', text: 'Current' },
    { element: libraryRef('Waiting'), memberKey: 'body.1', text: '+ Waiting' },
  ]);
  assert.deepEqual(projection.members
    .filter(item => item.presentationId === enumeration.presentationId)
    .map(item => item.memberKey), ['body.0', 'body.1', 'attributes.0', 'operations.0']);
  assert.deepEqual(glyph(projection, 'LoanState').body, ['Current', '+ Waiting']);
});

test('an empty Enumeration has an empty literal binding', () => {
  const projection = project();
  assert.deepEqual(binding(projection, 'ReviewState').literals, []);
  assert.deepEqual(glyph(projection, 'ReviewState').body, []);
});

test('literal identities survive repeated view occurrences', () => {
  const workspace = libraryStructuralWorkspace();
  const first = binding(project(workspace), 'LoanState');
  const second = binding(project(workspace, showTypes, 'loan-types'), 'LoanState');
  assert.deepEqual(first.literals, second.literals);
  assert.notEqual(first.presentationId, second.presentationId);
});

test('native DataType and PrimitiveType presentation is independent of Profile applications', () => {
  const projection = project();
  assert.deepEqual(projection.structuralTypes.map(item => [item.metaclass, item.keyword, item.keywordIsProfileApplication]), [
    ['Enumeration', 'enumeration', false], ['Enumeration', 'enumeration', false],
    ['DataType', 'dataType', false], ['DataType', 'dataType', false],
    ['PrimitiveType', 'primitive', false],
  ]);
  assert.equal(glyph(projection, 'ShelfPosition').stereotype, 'primitive');
  assert.equal(projection.profileApplications, undefined);
});

test('DataType direct Properties and Operations share the measured members', () => {
  const projection = project();
  const node = glyph(projection, 'ArchiveShelf');
  assert.equal(node.attributes[0].display, 'position: ShelfPosition [1]');
  assert.equal(node.operations[0].display, 'next(): ShelfPosition [1]');
  const operation = projection.operations.find(item => item.operation.ref === 'next');
  assert.equal(operation.result.parameter.ref, 'following');
  assert.equal(operation.result.type.resource, 'urn:example:library-shelf-registry');
});

test('cross-resource DataType Generalization points to its explicit general type', () => {
  const projection = project();
  const relationship = projection.relationships[0];
  assert.deepEqual(relationship.sources, [libraryRef('ArchiveShelf')]);
  assert.deepEqual(relationship.targets, [{ resource: 'urn:example:library-shelf-registry', ref: 'ShelfNumber' }]);
  assert.equal(projection.diagram.edges[0].to, binding(projection, 'ShelfNumber').presentationId);
});

test('opt-in, edition and bounded work are checked before returning a shape', () => {
  const workspace = libraryStructuralWorkspace();
  assert.throws(() => project(workspace, {}), code('native-class-metaclass-unavailable'));
  assert.throws(() => project(workspace, { ...showTypes, maxStructuralSteps: 2 }), code('native-structural-type-budget'));
  assert.throws(() => project({ ...workspace, model: { ...workspace.model, umlVersion: '2.5' } }, { showStructuralTypes: true }),
    code('native-structural-type-version'));
  assert.throws(() => parseNativeStructuralTypeOptions({ maxStructuralSteps: 0 }), code('native-structural-type-options'));
  assert.deepEqual(parseNativeStructuralTypeOptions({}), { showStructuralTypes: false, maxStructuralSteps: 100000 });
});

test('inverse ownership with multiple literals requires an explicit row order', () => {
  const workspace = libraryStructuralWorkspace();
  delete source(workspace, 'LoanState').properties.ownedLiteral;
  for (const ref of ['Current', 'Waiting']) {
    source(workspace, ref).properties.enumeration = [{ ref: 'LoanState' }];
  }
  assert.throws(() => project(workspace), code('native-enumeration-order-inconclusive'));
});

test('wrong-kind and ambiguous Generalization ends are diagnosed', () => {
  const workspace = libraryStructuralWorkspace();
  const wrongKind = structuredClone(workspace);
  source(wrongKind, 'sharesNumbering').properties.general = [{ ref: 'Book' }];
  assert.throws(() => project(wrongKind), code('Classifier-specialize_type'));
  const view = workspace.views.find(view => view.id === 'storage-types');
  const general = view.occurrences.find(item => item.id === 'ShelfNumber');
  view.occurrences.push({ ...general, id: 'ShelfNumber-duplicate' });
  assert.throws(() => project(workspace), code('native-endpoint-occurrence-unavailable'));
});

test('unsupported default captions retain the diagnostic location of the native Property', () => {
  const workspace = libraryStructuralWorkspace();
  source(workspace, 'position').properties.defaultValue = [{ ref: 'InitialPosition' }];
  workspace.model.resources[0].elements.push({
    id: 'InitialPosition', metaclass: 'LiteralInteger', properties: { value: [{ integer: '2' }] },
  });
  assert.throws(() => project(workspace), error => error instanceof SemanticDataError &&
    error.diagnostics.some(item => item.code === 'native-property-notation-unavailable' &&
      item.elementId === 'position' && item.path.endsWith('/properties/defaultValue')));
});

test('canonical body presentations refer to an existing row', () => {
  const validation = validateModel({
    type: 'class', nodes: [{ id: 'Kind', kind: 'enumeration', body: ['First'], bodyPresentations: { 1: { display: 'Second' } } }],
  });
  assert.ok(validation.diagnostics.some(item => item.code === 'member-presentation-reference'));
});

test('both renderer backends measure literal compartments and preserve all four layout directions', async () => {
  const workspace = libraryStructuralWorkspace();
  const caption = '+ ' + 'Waiting for storage allocation '.repeat(12).trim();
  source(workspace, 'Waiting').properties.name = [caption];
  for (const renderer of ['inkstick', 'excalidraw']) {
    let downward;
    for (const direction of ['up', 'down', 'left', 'right']) {
      const { image, projection } = await renderNativeClassView(workspace, 'storage-types', {
        ...showTypes, renderer, direction, seed: 73,
      });
      if (direction === 'down') downward = { image, projection };
      const document = new DOMParser().parseFromString(image.svg, 'image/svg+xml');
      const enumeration = image.layout.nodes.find(node => node.node.id === binding(projection, 'LoanState').presentationId);
      const primitive = image.layout.nodes.find(node => node.node.id === binding(projection, 'ShelfPosition').presentationId);
      assert.deepEqual(primitive.header.map(row => row.text), ['«primitive»', 'ShelfPosition']);
      assert.deepEqual(enumeration.compartments.map(rows => [...new Set(rows.map(row => row.key))]),
        [['attributes.0'], ['operations.0'], ['body.0', 'body.1']]);
      const waiting = enumeration.compartments[2].filter(row => row.key === 'body.1');
      assert.equal(waiting.map(row => row.text).join(' '), caption);
      assert.ok(waiting.length > 1 && waiting.every(row => !row.icon));
      assert.ok(image.layout.nodes.every(node => Number.isFinite(node.width) && Number.isFinite(node.height)));
      assert.match(document.documentElement.textContent, /«enumeration»/);
      assert.match(image.svg, /data-kind="generalization" data-source-marker="none" data-target-marker="triangle"/);
    }
    const same = await renderNativeClassView(workspace, 'storage-types', { ...showTypes, renderer, direction: 'down', seed: 73 });
    const different = await renderNativeClassView(workspace, 'storage-types', { ...showTypes, renderer, direction: 'down', seed: 74 });
    assert.equal(downward.image.svg, same.image.svg);
    assert.notEqual(downward.image.svg, different.image.svg);
    assert.deepEqual(downward.projection.structuralTypes, different.projection.structuralTypes);
  }
});
