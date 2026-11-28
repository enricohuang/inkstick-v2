import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NativeSequenceWorkspaceRepository, projectNativeSequenceViews, SemanticDataError,
} from '@inkstick/core';
import { interaction } from '../examples/semantic/locker-sequence-view.mjs';
import { lockerSequenceViews, selections } from '../examples/semantic/locker-sequence-edit.mjs';

const repository = () => new NativeSequenceWorkspaceRepository(lockerSequenceViews(), { selections });
const errorCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);
const replyName = view => view.messages.find(item => item.element.ref === 'reply').native.name;

test('one edit publishes model names and view placement across selected Sequence views', () => {
  const repo = repository();
  const before = repo.projections();
  const change = repo.beginTransaction();
  const audit = structuredClone(repo.bindings().view('audit'));
  audit.interactionView.lifelineOrder.reverse();
  change.model.renameElement(interaction.resource, 'reply', 'door released');
  change.replaceView(audit).commit();
  assert.equal(repo.revision, 1);
  const [primary, changedAudit] = repo.projections().views;
  assert.deepEqual(primary.diagram.participants, changedAudit.diagram.participants);
  assert.equal(replyName(primary), 'door released');
  assert.equal(replyName(changedAudit), 'door released');
  assert.equal(replyName(before.views[0]), 'accepted');
  assert.equal(repo.snapshot(), primary.workspace);
  assert.equal(repo.snapshot(), changedAudit.workspace);
});

test('a refused second selected view leaves existing bindings, revision and projections intact', () => {
  const repo = repository();
  const before = { workspace: repo.snapshot(), bindings: repo.bindings(), projection: repo.projections() };
  const change = repo.beginTransaction();
  change.model.renameElement(interaction.resource, 'reply', 'unpublished');
  change.setOccurrenceHidden('audit', 'view-replyReceive', true);
  assert.throws(() => change.commit(), errorCode('native-sequence-hidden-end'));
  assert.equal(repo.revision, 0);
  assert.equal(repo.snapshot(), before.workspace);
  assert.equal(repo.bindings(), before.bindings);
  assert.equal(repo.projections(), before.projection);
});

test('an intervening successful commit prevents a stale Sequence transaction from publishing', () => {
  const repo = repository();
  const stale = repo.beginTransaction();
  const current = repo.beginTransaction();
  current.model.renameElement(interaction.resource, 'reply', 'new reply');
  current.commit();
  stale.model.renameElement(interaction.resource, 'reply', 'old reply');
  assert.throws(() => stale.commit(), errorCode('stale-transaction'));
  assert.equal(repo.revision, 1);
  assert.deepEqual(repo.projections().views.map(replyName), ['new reply', 'new reply']);
});

test('multiple Sequence views share one work counter with finite selection inputs', () => {
  const workspace = lockerSequenceViews();
  const single = projectNativeSequenceViews(workspace, selections.slice(0, 1));
  const both = projectNativeSequenceViews(workspace, selections);
  assert.equal(both.views[0].work.usedInteractionSteps, single.work.usedInteractionSteps);
  assert.equal(both.views[1].work.usedInteractionSteps, both.work.usedInteractionSteps);
  assert.ok(both.work.usedInteractionSteps > single.work.usedInteractionSteps * 1.8);
  assert.throws(() => projectNativeSequenceViews(workspace, selections,
    { maxInteractionSteps: single.work.usedInteractionSteps + 5 }), error => error instanceof SemanticDataError &&
      error.diagnostics.some(item => item.category === 'inconclusive'));
  assert.throws(() => projectNativeSequenceViews(workspace, [selections[0], selections[0]]),
    errorCode('native-sequence-selection-duplicate'));
  assert.throws(() => projectNativeSequenceViews(workspace, []), errorCode('native-sequence-selection-shape'));
});
