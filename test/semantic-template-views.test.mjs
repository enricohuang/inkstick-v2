import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getNativeClassViewCapabilities, parseNativeTemplateViewOptions, projectNativeClassView,
  renderNativeClassView, rendererNames, SemanticDataError,
} from '@inkstick/core';
import { catalogueRef, record, refs } from '../examples/semantic/catalogue-template-transfer.mjs';
import { catalogueTemplateWorkspace } from '../examples/semantic/catalogue-template-view.mjs';

const options = { showTemplates: true, showOperations: true };
const project = (workspace = catalogueTemplateWorkspace(), chosen = options) =>
  projectNativeClassView(workspace, 'catalogue-templates', chosen);
const element = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const rejects = (fn, code, category) => assert.throws(fn, error =>
  error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (category === undefined || item.category === category)));

test('template projection preserves source and presents explicitly typed scalar defaults', () => {
  const workspace = catalogueTemplateWorkspace();
  const saved = structuredClone(workspace);
  const view = project(workspace);
  assert.deepEqual(workspace, saved);
  assert.deepEqual(view.diagram.nodes[0].templateParameters, ['Entry: Class', 'pageSize: Integer = 25']);
  assert.equal(view.diagram.nodes[1].label, 'Book catalogue\n«bind» Catalogue<Entry → Book, pageSize → 25>');
  assert.equal(view.templates[1].canonicalModelChanged, false);
  assert.equal(view.templates[1].keywordIsProfileApplication, false);
  assert.deepEqual(view.templates[0].formals[1].defaultLiteral.value, { kind: 'integer', value: '25' });
  assert.equal(view.templates[0].formals[1].defaultLiteral.scalarStored, true);
  delete element(workspace, 'defaultPageSize').properties.value;
  const shownDefault = project(workspace).templates[0].formals[1].defaultLiteral;
  assert.equal(shownDefault.scalarStored, false);
  assert.equal(shownDefault.text, '0');
});

test('bound member rows use effective Types and retain their original qualified identities', () => {
  const view = project();
  const [template, bound] = view.diagram.nodes;
  assert.match(template.attributes[0].display, /entry: Entry/);
  assert.match(bound.attributes[0].display, /entry: Book/);
  assert.match(bound.operations[0].display, /lookup\(\): Book/);
  const operation = view.templateMembers.find(row => row.memberKey === 'operations.0');
  assert.deepEqual(operation.member, catalogueRef('lookup'));
  assert.deepEqual(operation.types, [{
    element: catalogueRef('result'), declared: catalogueRef('Entry'), effective: catalogueRef('Book'),
  }]);
  assert.ok(operation.copy);
  const part = view.operations.find(row => row.presentationId === bound.id).result;
  assert.deepEqual(part.type, catalogueRef('Book'));
});

test('partial bindings show unbound formals and only apply supplied substitutions', () => {
  const workspace = catalogueTemplateWorkspace();
  delete element(workspace, 'EntryFormal').properties.default;
  delete element(workspace, 'BookBinding').properties.parameterSubstitution;
  workspace.model.resources[0].elements = workspace.model.resources[0].elements.filter(item => item.id !== 'SelectBook');
  const view = project(workspace);
  assert.equal(view.diagram.nodes[1].label, 'Book catalogue\n«bind» Catalogue<Entry → unbound, pageSize → 25>');
  assert.deepEqual(view.templates[1].remainingFormals, [catalogueRef('EntryFormal')]);
  assert.match(view.diagram.nodes[1].attributes[0].display, /entry: Entry/);
});

test('classifier formals retain their constraints and qualified reference defaults', () => {
  const workspace = catalogueTemplateWorkspace();
  const formal = element(workspace, 'EntryFormal');
  formal.properties.default = refs('Book');
  formal.properties.constrainingClassifier = refs('Book');
  element(workspace, 'Entry').properties.generalization = refs('EntryExtendsBook');
  workspace.model.resources[0].elements.push(
    record('EntryExtendsBook', 'Generalization', { general: refs('Book') }),
  );
  const visible = project(workspace).templates[0].formals[0];
  assert.deepEqual(visible.constrainingClassifiers, [catalogueRef('Book')]);
  assert.deepEqual(visible.default, catalogueRef('Book'));
  assert.equal(visible.caption, 'Entry: Class extends Book = Book');
});

test('selected Interface and DataType templates use their own classifier notation', async () => {
  for (const [metaclass, kind, keyword] of [
    ['Interface', 'interface', 'interface'], ['DataType', 'datatype', 'dataType'],
  ]) {
    const workspace = catalogueTemplateWorkspace();
    for (const id of ['Catalogue', 'BookCatalogue']) element(workspace, id).metaclass = metaclass;
    for (const id of ['entry', 'related', 'lookup']) element(workspace, id).properties.visibility = ['public'];
    for (const renderer of rendererNames) {
      const { image, projection } = await renderNativeClassView(workspace, 'catalogue-templates', {
        ...options, showInterfaces: true, showStructuralTypes: true, renderer,
      });
      assert.equal(projection.diagram.nodes[0].kind, kind);
      assert.match(image.svg, /data-template-owner=/);
      assert.match(image.svg, new RegExp(`«${keyword}»`));
      assert.match(image.svg, /pageSize: Integer = 25/);
    }
  }
});

test('missing native Type and bounded work report actionable diagnostics', () => {
  rejects(() => project(catalogueTemplateWorkspace(), { ...options, maxTemplateViewSteps: 1 }),
    'native-template-view-budget', 'inconclusive');
  rejects(() => parseNativeTemplateViewOptions({ maxTemplateViewSteps: 0 }),
    'native-template-view-options', 'malformed-transport');
  const workspace = catalogueTemplateWorkspace();
  delete element(workspace, 'pageSize').properties.type;
  delete element(workspace, 'PageSizeFormal').properties.ownedDefault;
  workspace.model.resources[0].elements = workspace.model.resources[0].elements.filter(item => item.id !== 'defaultPageSize');
  rejects(() => project(workspace), 'native-template-value-type-inconclusive', 'inconclusive');
});

test('template notation is opt-in and edition-gated in discovery and projection', () => {
  const workspace = catalogueTemplateWorkspace();
  const legacy = project(workspace, { showOperations: true });
  assert.equal(legacy.templates, undefined);
  assert.equal(legacy.diagram.nodes[1].label, 'Book catalogue');
  assert.deepEqual(legacy.diagram.nodes[1].attributes, []);
  assert.equal(getNativeClassViewCapabilities().templateViews.default, false);
  workspace.model.umlVersion = '2.5';
  rejects(() => project(workspace), 'native-template-view-version', 'unsupported-capability');
});
