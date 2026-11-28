import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeTimingWorkspaceRepository, projectNativeTimingViews, SemanticDataError } from '@inkstick/core';
import { interaction } from '../examples/semantic/locker-timing-view.mjs';
import { lockerTimingViews, timingSelections } from '../examples/semantic/locker-timing-edit.mjs';

const repository = () => new NativeTimingWorkspaceRepository(lockerTimingViews(), { selections: timingSelections });
const refusal = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('selected Timing views publish a model rename and a changed exact sample together', () => {
  const repo = repository();
  const before = repo.projections();
  const change = repo.beginTransaction();
  const alternate = structuredClone(repo.bindings().view('audit-timing'));
  alternate.timingView.samples.find(sample => sample.id === 'requestArrives').at = '9007199254740996.625';
  change.model.renameElement(interaction.resource, 'ResponseWindow', 'Receipt window');
  change.replaceView(alternate).commit();
  assert.equal(repo.revision, 1);
  assert.deepEqual(repo.projections().views.map(view => view.constraints[0].displayValue.text), ['25e-1', '2625e-3']);
  assert.ok(repo.projections().views.every(view => view.constraints[0].label.startsWith('Receipt window ')));
  assert.ok(before.views.every(view => view.constraints[0].displayValue.text === '25e-1'));
  assert.ok(repo.projections().views.every(view => view.workspace === repo.snapshot()));
});

test('an invalid exact sample in the second selected view rolls back the full candidate', () => {
  const repo = repository();
  const old = { model: repo.snapshot(), bindings: repo.bindings(), projections: repo.projections() };
  const change = repo.beginTransaction();
  const alternate = structuredClone(repo.bindings().view('audit-timing'));
  alternate.timingView.samples[1].at = '9007199254741009.125';
  change.model.renameElement(interaction.resource, 'ResponseWindow', 'unpublished name');
  change.replaceView(alternate);
  assert.throws(() => change.commit(), refusal('native-timing-sample-window'));
  assert.equal(repo.revision, 0);
  assert.equal(repo.snapshot(), old.model);
  assert.equal(repo.bindings(), old.bindings);
  assert.equal(repo.projections(), old.projections);
});

test('a stale Timing transaction cannot replace a successful revision', () => {
  const repo = repository();
  const stale = repo.beginTransaction();
  const latest = repo.beginTransaction();
  latest.model.renameElement(interaction.resource, 'ResponseWindow', 'Accepted limit');
  latest.commit();
  stale.model.renameElement(interaction.resource, 'ResponseWindow', 'Older limit');
  assert.throws(() => stale.commit(), refusal('stale-transaction'));
  assert.equal(repo.revision, 1);
  assert.ok(repo.projections().views.every(view => view.constraints[0].label.startsWith('Accepted limit ')));
});

test('Timing view sets share a work allowance and reject repeated selection IDs', () => {
  const workspace = lockerTimingViews();
  const first = projectNativeTimingViews(workspace, timingSelections.slice(0, 1));
  const both = projectNativeTimingViews(workspace, timingSelections);
  assert.equal(both.views[1].work.usedInteractionSteps, both.work.usedInteractionSteps);
  assert.ok(both.work.usedInteractionSteps > first.work.usedInteractionSteps * 1.8);
  assert.throws(() => projectNativeTimingViews(workspace, timingSelections, {
    maxInteractionSteps: first.work.usedInteractionSteps + 5,
  }), error => error instanceof SemanticDataError && error.diagnostics.some(item => item.category === 'inconclusive'));
  assert.throws(() => projectNativeTimingViews(workspace, [timingSelections[0], timingSelections[0]]),
    refusal('native-timing-selection-duplicate'));
});
