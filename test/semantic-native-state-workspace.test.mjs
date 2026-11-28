import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeStateWorkspaceRepository, projectNativeStateViews, SemanticDataError } from '@inkstick/core';
import { lockerStateWorkspace, stateMachine } from '../examples/semantic/locker-state-machine.mjs';

const selections = ['side-view', 'locker'].map(view => ({ view, stateMachine }));
const repository = () => new NativeStateWorkspaceRepository(lockerStateWorkspace(), { selections });
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('StateMachine view sets share bindings and one work counter', () => {
  const workspace = lockerStateWorkspace();
  const one = projectNativeStateViews(workspace, selections.slice(0, 1));
  const both = projectNativeStateViews(workspace, selections, { regionLayout: 'side-by-side' });
  assert.deepEqual(both.views.map(item => item.viewId), ['side-view', 'locker']);
  assert.equal(both.views[0].workspace, both.views[1].workspace);
  assert.ok(both.work.usedStateSteps > one.work.usedStateSteps);
  assert.throws(() => projectNativeStateViews(workspace, selections, { maxStateSteps: one.work.usedStateSteps }),
    diagnostic('native-state-view-budget'));
});

test('native State and Trigger edits publish to both selected views', () => {
  const views = repository();
  const before = views.snapshot();
  const edit = views.beginTransaction();
  edit.model.renameElement(stateMachine.resource, 'Unlocked', 'Parcel ready');
  edit.model.renameElement(stateMachine.resource, 'accepted', 'scan accepted');
  const after = edit.commit();
  assert.equal(views.revision, 1);
  assert.equal(views.snapshot(), after);
  assert.notEqual(before, after);
  for (const view of views.projections().views) {
    assert.equal(view.workspace, after);
    assert.ok(view.diagram.nodes.some(item => item.label === 'Parcel ready'));
    assert.match(view.transitions.find(item => item.identity.ref === 'open').captions.text, /scan accepted/);
  }
});

test('failed selected State projections and stale edits retain the complete previous view set', () => {
  const views = repository();
  const before = views.projections();
  const rejected = views.beginTransaction();
  rejected.setOccurrenceHidden('locker', 'Unlocked', true);
  assert.throws(() => rejected.commit(), diagnostic('native-state-endpoint-occurrence'));
  assert.equal(views.revision, 0);
  assert.equal(views.projections(), before);
  const stale = views.beginTransaction();
  views.beginTransaction().commit();
  const published = views.projections();
  assert.throws(() => stale.commit(), diagnostic('stale-transaction'));
  assert.equal(views.projections(), published);
});
