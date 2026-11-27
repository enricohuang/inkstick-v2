import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  applyNativeUmlProfile, applyNativeUmlStereotype, createNativeUmlProfile,
  nativeExpandedProfileLibraries, parseNativeProfileDisplay, parseDiagram,
  projectNativeClassView, renderNativeClassView, SemanticDataError, SemanticWorkspaceRepository,
} from '@inkstick/core';
import { libraryOperationWorkspace } from '../examples/semantic/library-operation-view.mjs';
import { catalogueProfileRef, libraryProfileView } from '../examples/semantic/library-profile-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';
import { auditXmiModel } from '../examples/semantic/xmi-audit-profile.mjs';
import { auditedIdentity } from '../examples/semantic/audit-tag-values.mjs';

const project = (sample = libraryProfileView(), profileDisplay = sample.profileDisplay) =>
  projectNativeClassView(sample.workspace, 'book-reviews', { profileDisplay });
const audit = projection => projection.profileApplications.filter(item => item.application.ref === 'bookAudit');
const select = (application, tag) => ({ instance: libraryRef(application), property: catalogueProfileRef(tag) });
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('classifier captions retain checked application and tag identities while the drawing stays passive', () => {
  const sample = libraryProfileView();
  const before = JSON.stringify(sample.workspace);
  const projection = project(sample);
  const item = audit(projection)[0];
  assert.deepEqual(item.application, libraryRef('bookAudit'));
  assert.deepEqual(item.stereotype, catalogueProfileRef('Audited'));
  assert.deepEqual(item.base, libraryRef('Book'));
  assert.deepEqual(item.profile, catalogueProfileRef('Quality'));
  assert.equal(item.label, '«Quality::Audited»\n{reviewer = "Ada"}\n{reviewed = false}');
  assert.deepEqual(projection.diagram.nodes[0].stereotypes, [
    { name: 'Quality::Audited', label: item.label, delimiters: 'none' },
  ]);
  assert.equal('profileData' in projection.diagram, false);
  assert.equal(JSON.stringify(sample.workspace), before);
});

test('tag bindings distinguish explicit text from an effective Boolean default', () => {
  const [{ tags }] = audit(project());
  assert.deepEqual(tags, [
    { property: catalogueProfileRef('reviewer'), values: ['Ada'], explicit: true, fromDefault: false, label: 'reviewer = "Ada"' },
    { property: catalogueProfileRef('reviewed'), values: [false], explicit: false, fromDefault: true, label: 'reviewed = false' },
  ]);
});

test('a Property caption binds its native Property and visible attribute row', () => {
  const projection = project();
  const item = projection.profileApplications.find(item => item.application.ref === 'holderRecord');
  const member = projection.members.find(member => member.presentationId === item.presentationId);
  assert.equal(item.memberKey, member.memberKey);
  assert.deepEqual(item.base, member.element);
  assert.equal(projection.diagram.nodes[0].attributes[0].display,
    '«Quality::Record» − holders: Member [0..*] {readOnly, ordered, nonunique}');
});

test('an atomic tag edit updates both occurrences without changing their bindings', () => {
  const sample = libraryProfileView();
  const repository = new SemanticWorkspaceRepository(sample.workspace);
  const before = project(sample);
  const transaction = repository.beginTransaction();
  transaction.model.setTaggedValues(libraryRef('bookAudit'), catalogueProfileRef('reviewer'), ['Grace']);
  transaction.commit();
  const after = project({ ...sample, workspace: repository.snapshot() });
  assert.deepEqual(after.nodes, before.nodes);
  assert.deepEqual(after.members, before.members);
  assert.equal(new Set(audit(after).map(item => item.presentationId)).size, 2);
  assert.ok(audit(after).every(item => item.label.includes('Grace')));
});

test('selected tags remain visible when stereotype names are hidden', () => {
  const sample = libraryProfileView();
  const projection = project(sample, { showStereotypes: false, taggedValues: [select('bookAudit', 'reviewed')] });
  assert.deepEqual(projection.profileApplications.map(item => item.label), ['{reviewed = false}', '{reviewed = false}']);
});

test('hiding an application and omitting tag selections are presentation changes', () => {
  const sample = libraryProfileView();
  const projection = project(sample, { hiddenApplications: [libraryRef('bookAudit')] });
  assert.deepEqual(projection.profileApplications.map(item => item.label), ['«Record»', '«Record»']);
  assert.equal(projection.workspace.model.profileData.instances.length, 2);
});

test('qualified names distinguish same-named stereotypes in different profiles', () => {
  const sample = libraryProfileView();
  const repository = new SemanticWorkspaceRepository(sample.workspace);
  const transaction = repository.beginTransaction();
  const resource = 'urn:example:library-compliance';
  const profile = transaction.model.defineProfile({
    uri: resource, id: 'Compliance', name: 'Compliance', namespace: 'urn:example:library-compliance:v1',
    stereotypes: [{ id: 'Audited', name: 'Audited', extends: 'Class' }],
  });
  transaction.model.applyProfile({ id: 'libraryCompliance', package: libraryRef('Library'), profile });
  transaction.model.applyStereotype({
    id: 'bookCompliance', resource: libraryRef('Book').resource, profile,
    stereotype: { resource, ref: 'Audited' }, base: libraryRef('Book'),
  });
  transaction.commit();
  const projection = project({ ...sample, workspace: repository.snapshot() }, {});
  assert.deepEqual(projection.diagram.nodes[0].stereotypes.map(item => item.name),
    ['Quality::Audited', 'Compliance::Audited']);
});

test('unknown, foreign and duplicate tag selections and excessive options are diagnosed', () => {
  const sample = libraryProfileView();
  const reviewer = select('bookAudit', 'reviewer');
  assert.throws(() => project(sample, { taggedValues: [select('missing', 'reviewer')] }), code('profile-caption-instance'));
  assert.throws(() => project(sample, { taggedValues: [select('holderRecord', 'reviewer')] }), code('profile-caption-property'));
  assert.throws(() => project(sample, { taggedValues: [reviewer, reviewer] }), code('profile-caption-selection-duplicate'));
  assert.throws(() => parseNativeProfileDisplay({ hiddenApplications: Array(8001).fill(reviewer.instance) }),
    code('profile-caption-selection-limit'));
});

test('a compatible Class application is displayed from its single active role', () => {
  const workspace = {
    format: 'inkstick.uml-workspace', version: 1, model: auditXmiModel(),
    views: [{ id: 'customer', kind: 'class', occurrences: [{ id: 'customer', element: auditedIdentity('Customer') }] }],
  };
  const projection = projectNativeClassView(workspace, 'customer');
  assert.deepEqual(projection.profileApplications.map(item => [item.application.ref, item.label]),
    [['CustomerLog', '«WorkflowLog»']]);
  assert.deepEqual(projection.workspace.model.profileData.instances.map(item => [item.base.ref, item.baseProperties.length]),
    [['Dispatch', 1], ['Customer', 1]]);
});

test('Operation and Parameter captions retain a selectable span in the literal signature', () => {
  const workspace = libraryOperationWorkspace();
  const libraries = nativeExpandedProfileLibraries();
  const uri = 'urn:example:loan-review';
  const profile = { resource: uri, ref: 'Review' };
  const resource = structuredClone(createNativeUmlProfile({
    uri, id: 'Review', name: 'Review', namespace: 'urn:example:loan-review:v1',
    stereotypes: [{ id: 'Checked', name: 'Checked', extends: 'Class' },
      { id: 'Validated', name: 'Validated', extends: 'Property' }],
  }));
  const element = id => resource.elements.find(element => element.id === id);
  for (const [placeholder, target, stereotype] of [
    ['Class', 'Operation', 'Checked'], ['Property', 'Parameter', 'Validated'],
  ]) {
    element('@profile/Review/import/' + placeholder).properties.importedElement = [libraries.metaclasses[target]];
    const base = element('@profile/Review/' + stereotype + '/base');
    base.properties.name = ['base_' + target];
    base.properties.type = [libraries.metaclasses[target]];
  }
  workspace.model = applyNativeUmlProfile({
    ...workspace.model, profileData: { version: 2, bindings: [], instances: [] },
    resources: [...workspace.model.resources, resource, ...libraries.resources],
  }, { id: 'reviewApplied', package: libraryRef('Library'), profile });
  for (const [id, base] of [['Checked', 'reserve'], ['Validated', 'requested']]) {
    workspace.model = applyNativeUmlStereotype(workspace.model, {
      id: id + 'Instance', resource: libraryRef(base).resource, profile,
      stereotype: { resource: uri, ref: id }, base: libraryRef(base),
      baseProperties: [{ resource: uri, ref: '@profile/Review/' + id + '/base' }],
    });
  }
  const projection = projectNativeClassView(workspace, 'catalogue', { showOperations: true });
  const row = projection.operations.find(item => item.operation.ref === 'reserve');
  const [part] = row.parameters;
  assert.match(row.text, /^«Checked» # reserve\(«Validated» in requested/);
  assert.equal(row.text.slice(part.start, part.end), '«Validated» in requested: Book [1]');
  assert.deepEqual(projection.profileApplications.map(item => item.memberKey),
    ['operations.0', 'operations.0.parameter:' + JSON.stringify([libraryRef('').resource, 'requested'])]);
});

test('a canonical presentation stereotype creates no semantic application', () => {
  const diagram = parseDiagram({
    type: 'class', nodes: [{ id: 'Book', kind: 'class', stereotype: 'Audited' }], edges: [],
  });
  assert.equal(diagram.nodes[0].stereotype, 'Audited');
  assert.equal('profileData' in diagram, false);
  assert.equal('profileApplications' in diagram, false);
});

test('both renderers use measured caption rows and paint XML-sensitive tag values as literal text', async () => {
  const sample = libraryProfileView();
  const repository = new SemanticWorkspaceRepository(sample.workspace);
  const transaction = repository.beginTransaction();
  transaction.model.setTaggedValues(libraryRef('bookAudit'), catalogueProfileRef('reviewer'), ['<b>A&B</b> ' + 'visible '.repeat(24)]);
  transaction.commit();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image } = await renderNativeClassView(repository.snapshot(), 'book-reviews', {
      renderer, profileDisplay: sample.profileDisplay,
    });
    const document = new DOMParser().parseFromString(image.svg, 'image/svg+xml');
    assert.equal(document.getElementsByTagName('b').length, 0);
    assert.ok(document.documentElement.textContent.includes('<b>A&B</b>'));
    assert.ok(image.layout.nodes.every(node =>
      node.header.length > 4 && node.headerHeight < node.height && node.header[0].text === '«Quality::Audited»'));
  }
});
