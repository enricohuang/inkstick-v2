import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeClassView, renderNativeClassView, SemanticDataError, SemanticWorkspaceRepository } from '@inkstick/core';
import { libraryMemberWorkspace } from '../examples/semantic/library-member-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const options = { showOperations: true, showInheritedMembers: true, showMemberModifiers: true };
const project = (workspace = libraryMemberWorkspace(), opts = options) => projectNativeClassView(workspace, 'catalogue', opts);
const rare = projection => projection.memberDetails.filter(member => member.viewClassifier.ref === 'RareBook');
const glyph = projection => projection.diagram.nodes.find(node => node.label === 'RareBook');
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('owned rows keep their order and inherited rows refer to their declaring classifier', () => {
  const projection = project();
  const details = rare(projection);
  assert.deepEqual(details.map(item => [item.member.ref, item.declaringClassifier.ref, item.inherited]), [
    ['specialist','RareBook',false], ['reservedBy','RareBook',false], ['shelfAccess','Book',true],
    ['cancel','Book',true], ['reserve','Book',true],
  ]);
  assert.ok(details.every(item => item.viewClassifier.ref === 'RareBook'));
  assert.equal(details.some(item => ['holders','librarian'].includes(item.member.ref)), false);
});

test('redefinition, subsetting and union captions preserve each exact native target', () => {
  const projection = project();
  const [specialist, reserved, shelf] = rare(projection);
  assert.deepEqual(specialist.redefines, [libraryRef('librarian')]);
  assert.deepEqual(reserved.subsets, [libraryRef('shelfAccess')]);
  assert.equal(shelf.derivedUnion, true);
  assert.deepEqual(glyph(projection).attributes.map(member => member.display), [
    'specialist: Member [1] {redefines Book::librarian}',
    'reserved by: Member [1] {subsets Book::shelf access}',
    '^ # /shelf access: Member [1] {readOnly} {union}',
  ]);
});

test('inherited Operation prefixes preserve parameter span and qualified identity', () => {
  const projection = project();
  const member = rare(projection).find(item => item.member.ref === 'reserve');
  const operation = projection.operations.find(item => item.presentationId === member.presentationId && item.memberKey === member.memberKey);
  assert.match(operation.text, /^\^ # reserve/);
  const [request] = operation.parameters;
  assert.equal(operation.text.slice(request.start, request.end), 'in requested: Book [1]');
  assert.deepEqual(request.parameter, libraryRef('requested'));
});

test('independent opt-ins and hidden rows keep the pre-existing view behavior', () => {
  const workspace = libraryMemberWorkspace();
  assert.equal(project(workspace, {}).memberDetails, undefined);
  const onlyModifiers = project(workspace, { showMemberModifiers: true });
  assert.ok(rare(onlyModifiers).every(item => !item.inherited));
  assert.equal(glyph(onlyModifiers).attributes.length, 2);
  const hidden = project(workspace, { ...options, showAttributes: false });
  assert.deepEqual(rare(hidden).map(item => item.member.ref), ['cancel','reserve']);
  assert.deepEqual(glyph(hidden).attributes, []);
  const noOperation = project(workspace, { ...options, showOperations: false });
  assert.ok(rare(noOperation).every(item => item.memberKey.startsWith('attributes.')));
});

test('renaming one declaring Property updates all caption references atomically', () => {
  const workspace = libraryMemberWorkspace();
  const repo = new SemanticWorkspaceRepository(workspace);
  const change = repo.beginTransaction();
  change.model.renameElement(libraryRef('').resource, 'shelfAccess', 'reserve access');
  change.commit();
  const after = project(repo.snapshot());
  const before = project(workspace);
  assert.deepEqual(rare(after), rare(before));
  assert.match(glyph(after).attributes[1].display, /subsets Book::reserve access/);
  assert.match(glyph(after).attributes[2].display, /\^ # \/reserve access/);
});

test('unsupported editions and bounded member work preserve distinct native diagnostics', () => {
  const workspace = libraryMemberWorkspace();
  assert.throws(() => project(workspace, { ...options, maxMemberSteps: 1 }), code('native-member-view-budget'));
  assert.throws(() => project({ ...workspace, model: { ...workspace.model, umlVersion: '2.5' } },
    { showInheritedMembers: true }), code('native-member-view-version'));
});

test('both renderers measure the expanded native captions in their shared member rows', async () => {
  const workspace = libraryMemberWorkspace();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(workspace, 'catalogue', { ...options, renderer });
    assert.deepEqual(rare(projection), rare(project(workspace)));
    const node = image.layout.nodes.find(node => node.node.label === 'RareBook');
    const rowText = key => node.compartments.flat().filter(row => row.key === key).map(row => row.text).join(' ');
    assert.match(rowText('attributes.0'), /redefines Book::librarian/);
    assert.match(rowText('attributes.2'), /\{union\}/);
    assert.ok(node.height > node.headerHeight);
  }
});
