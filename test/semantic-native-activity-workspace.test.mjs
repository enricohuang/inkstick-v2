import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeActivityWorkspaceRepository, SemanticDataError } from '@inkstick/core';
import { activity, activityViews, parcelActivityWorkspace } from '../examples/semantic/parcel-activity-view.mjs';
import { parcelActivityRef } from '../examples/semantic/parcel-activity-inspection.mjs';

const repo = options => new NativeActivityWorkspaceRepository(parcelActivityWorkspace(), { selections: activityViews, ...options });
const rejects = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);
const changeMembership = edit => {
  edit.model.setRecordProperty(activity.resource, 'desk', 'node',
    ['start', 'fork', 'weigh', 'scan'].map(parcelActivityRef));
  edit.model.setRecordProperty(activity.resource, 'sorting', 'node',
    ['join', 'finish'].map(parcelActivityRef));
};

test('native model and lane repairs publish together across selected Activity views', () => {
  const repository = repo();
  const previous = repository.snapshot();
  const edit = repository.beginTransaction();
  edit.setOccurrenceParent('details', 'scan', 'desk');
  changeMembership(edit);
  edit.model.renameElement(activity.resource, 'scan', 'Verify the carrier label');
  const committed = edit.commit();
  assert.equal(committed, repository.snapshot());
  assert.equal(repository.revision, 1);
  assert.notEqual(previous, committed);
  for (const projection of repository.projections().views) {
    assert.equal(projection.workspace, committed);
    const scan = projection.nodes.find(node => node.element.ref === 'scan');
    assert.equal(scan.lane?.partition.ref, projection.viewId === 'details' ? 'desk' : undefined);
    assert.match(projection.diagram.nodes.find(node => node.id === scan.presentationId).label, /Verify the carrier label/);
  }
});

test('a failed view projection leaves the workspace and all its bindings unchanged', () => {
  const repository = repo();
  const original = repository.snapshot();
  const bindings = repository.bindings();
  const projections = repository.projections();
  const edit = repository.beginTransaction();
  edit.setOccurrenceHidden('details', 'scan', true);
  edit.model.renameElement(activity.resource, 'scan', 'A change in the same transaction');
  assert.throws(() => edit.commit(), rejects('native-activity-endpoint-occurrence'));
  assert.equal(repository.snapshot(), original);
  assert.equal(repository.bindings(), bindings);
  assert.equal(repository.projections(), projections);
  assert.equal(repository.revision, 0);
});

test('a stale Activity transaction leaves the later published revision intact', () => {
  const repository = repo();
  const stale = repository.beginTransaction();
  repository.beginTransaction().commit();
  const published = repository.snapshot();
  stale.model.renameElement(activity.resource, 'scan', 'Old edit');
  assert.throws(() => stale.commit(), rejects('stale-transaction'));
  assert.equal(repository.snapshot(), published);
  assert.equal(repository.revision, 1);
});

test('exhausting the shared publication budget retains the last approved snapshot', () => {
  const maximum = repo().projections().work.usedActivitySteps;
  const repository = repo({ maxActivitySteps: maximum });
  const original = repository.snapshot();
  const edit = repository.beginTransaction();
  edit.model.renameElement(activity.resource, 'scan', 'A longer name that needs more caption work');
  assert.throws(() => edit.commit(), rejects('native-activity-view-budget'));
  assert.equal(repository.snapshot(), original);
  assert.equal(repository.revision, 0);
});
