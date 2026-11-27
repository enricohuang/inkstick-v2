import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectNativeDocument, inspectNativeUmlModel } from '@inkstick/core';
import { catalogueTemplateWorkspace } from '../examples/semantic/catalogue-template-view.mjs';
import { catalogueRef } from '../examples/semantic/catalogue-template-transfer.mjs';
import { libraryWorkspace } from '../examples/semantic/library-workspace.mjs';
import { libraryProfileView } from '../examples/semantic/library-profile-view.mjs';
import { measuredLibraryView } from '../examples/semantic/library-measured-umldi.mjs';

test('native model inspection reports implemented facets and source-based multiplicities', () => {
  const workspace = libraryWorkspace();
  const report = inspectNativeUmlModel(workspace.model);
  assert.equal(report.format, 'inkstick.uml-inspection');
  assert.equal(report.status, 'partial');
  assert.equal(report.fullModelValidation, false);
  assert.equal(report.diagnostics.length, 0);
  assert.ok(report.facets.some(facet => facet.id === 'association-ends' && facet.status === 'pass-facet'));
  assert.ok(report.multiplicities.some(item => item.ref === 'bookEnd' && item.status === 'computed'));
  assert.ok(Object.isFrozen(report.facets));
});

test('selected transfers and effective classifier compositions expose their native roots', () => {
  const workspace = catalogueTemplateWorkspace();
  const before = structuredClone(workspace);
  const report = inspectNativeDocument(JSON.stringify(workspace), {
    classifierCompositions: [catalogueRef('BookCatalogue')],
    templateTransfers: JSON.stringify([catalogueRef('BookBinding')]),
  });
  assert.equal(report.format, 'inkstick.uml-workspace-inspection');
  assert.equal(report.model.templateTransfers.length, 1);
  assert.equal(report.model.templateTransfers[0].template.ref, 'Catalogue');
  assert.deepEqual(report.model.classifierCompositions[0].root, catalogueRef('BookCatalogue'));
  assert.deepEqual(workspace, before);
});

test('checking a literal value and redefinitions uses the existing native indexes', () => {
  const { model } = catalogueTemplateWorkspace();
  const result = inspectNativeUmlModel(model, {
    valueQueries: [{ value: catalogueRef('defaultPageSize'), query: 'integerValue' }],
    redefinitionChecks: true,
  });
  assert.deepEqual(result.valueQueries[0].value, { kind: 'integer', value: '25' });
  assert.equal(result.redefinitions.status, 'pass-facet');
});

test('profile applications and tag defaults are checked in the same versioned report', () => {
  const { workspace } = libraryProfileView();
  const result = inspectNativeDocument(workspace);
  assert.equal(result.status, 'partial');
  assert.equal(result.facets[1].status, 'pass-facet');
  assert.equal(result.model.facets.at(-1).id, 'profile-applications');
  assert.equal(result.model.profileApplications.status, 'pass-facet');
  assert.ok(result.model.taggedValues);
});

test('workspace reference problems retain their occurrence path', () => {
  const workspace = structuredClone(libraryWorkspace());
  workspace.views[0].occurrences[0].element.ref = 'MissingMember';
  const result = inspectNativeDocument(workspace);
  assert.equal(result.status, 'rejected');
  assert.ok(result.diagnostics.some(item => item.path === '/views/0/occurrences/0/element'));
});

test('bounded reference failures are inconclusive and malformed JSON is rejected', () => {
  const limited = inspectNativeUmlModel(libraryWorkspace().model, { maxReferenceFacts: 1 });
  assert.equal(limited.status, 'inconclusive');
  assert.equal(limited.facets.find(item => item.id === 'reference-relations').status, 'inconclusive');
  const malformed = inspectNativeDocument('{"format":');
  assert.equal(malformed.status, 'rejected');
  assert.ok(malformed.diagnostics.length);
});

test('diagram dispatch applies pinned UMLDI rules and rejects model-only switches', async () => {
  const { umlDi } = await measuredLibraryView({ nary: true });
  const result = inspectNativeDocument(umlDi.document, { diagramRules: true });
  assert.equal(result.format, 'inkstick.uml-diagram-inspection');
  const invalidOptions = inspectNativeDocument(umlDi.document, { redefinitionChecks: true });
  assert.equal(invalidOptions.status, 'rejected');
  assert.equal(invalidOptions.diagnostics[0].code, 'diagram-inspection-option-unavailable');
  assert.equal(inspectNativeDocument(libraryWorkspace(), { diagramRules: true }).diagnostics.at(-1).code,
    'diagram-rules-format-required');
});
