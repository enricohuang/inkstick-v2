import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeStaticWorkspaceRepository, projectNativeStaticViews, SemanticDataError } from '@inkstick/core';
import { parcelOperationsWorkspace, selections } from '../examples/semantic/parcel-operations-workspace.mjs';

const options = { selections };
const create = () => new NativeStaticWorkspaceRepository(parcelOperationsWorkspace(), options);
const has = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('mixed selected views share their qualified workspace and report cumulative projection work', () => {
  const workspace = parcelOperationsWorkspace();
  const result = projectNativeStaticViews(workspace, options);
  assert.deepEqual(result.views.map(view => view.diagram.type), ['activity', 'state', 'sequence', 'timing']);
  assert.ok(result.views.every(view => view.workspace === result.workspace));
  assert.equal(result.work.usedViewSteps, result.views.at(-1).work.usedInteractionSteps);
  assert.equal(result.work.nativeAdmissionIncluded, false);
  assert.equal(result.fullModelValidation, false);
  assert.ok(Object.isFrozen(result.views));
});

test('mixed-workspace edits publish two independent model resources under one revision', () => {
  const repo = create();
  const old = repo.projections();
  const edit = repo.beginTransaction();
  edit.model.renameElement(selections[1].stateMachine.resource, 'Unlocked', 'Pickup available');
  edit.model.renameElement(selections[2].interaction.resource, 'reply', 'ready for pickup');
  edit.commit();
  const [, state, sequence] = repo.projections().views;
  assert.ok(state.diagram.nodes.some(node => node.label === 'Pickup available'));
  assert.equal(sequence.messages.find(message => message.element.ref === 'reply').native.name, 'ready for pickup');
  assert.equal(repo.revision, 1);
  assert.notEqual(repo.snapshot(), old.workspace);
  assert.equal(old.views[2].messages.find(message => message.element.ref === 'reply').native.name, 'accepted');
});

test('a late Timing refusal leaves the whole mixed edit and old binding index intact', () => {
  const repo = create();
  const before = repo.projections();
  const binding = repo.bindings();
  const edit = repo.beginTransaction();
  edit.model.renameElement(selections[1].stateMachine.resource, 'Unlocked', 'unpublished');
  const timing = structuredClone(binding.view('pickup-timing'));
  timing.timingView.samples[0].at = '9007199254741020.000';
  edit.replaceView(timing);
  assert.throws(() => edit.commit(), has('native-timing-sample-window'));
  assert.equal(repo.projections(), before);
  assert.equal(repo.bindings(), binding);
  assert.equal(repo.revision, 0);
});

test('the common view counter refuses exhaustion and duplicate selections', () => {
  const workspace = parcelOperationsWorkspace();
  const set = projectNativeStaticViews(workspace, options);
  assert.throws(() => projectNativeStaticViews(workspace, { ...options, maxViewSteps: set.work.usedViewSteps - 1 }),
    error => error instanceof SemanticDataError && error.diagnostics.some(item => item.category === 'inconclusive'));
  assert.throws(() => projectNativeStaticViews(workspace, { selections: [selections[0], selections[0]] }),
    has('native-static-selection-duplicate'));
});
