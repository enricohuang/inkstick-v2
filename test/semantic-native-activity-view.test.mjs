import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeActivityView, projectNativeActivityViews, render, SemanticDataError } from '@inkstick/core';
import { activity, activityViews, parcelActivityWorkspace } from '../examples/semantic/parcel-activity-view.mjs';

const project = (workspace = parcelActivityWorkspace(), options = {}) =>
  projectNativeActivityView(workspace, 'details', { activity, ...options });
const element = (workspace, ref) => workspace.model.resources[0].elements.find(item => item.id === ref);
const details = workspace => workspace.views.find(view => view.id === 'details');
const rejects = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('native Activity projections keep qualified nodes, flows, and partition memberships', async () => {
  const workspace = parcelActivityWorkspace();
  const projection = project(workspace, { seed: 79 });
  assert.deepEqual(projection.workspace, workspace);
  assert.deepEqual(projection.partitions.map(item => item.partition.ref), ['desk', 'sorting']);
  const scan = projection.nodes.find(item => item.element.ref === 'scan');
  assert.deepEqual(scan.owner, activity);
  assert.equal(scan.lane.partition.ref, 'sorting');
  assert.deepEqual(scan.body, ['Check the carrier barcode']);
  const role = projection.relationships.find(item => item.element.ref === 'scanned');
  assert.equal(role.sources[0].ref, 'scan');
  assert.equal(role.targets[0].ref, 'join');
  assert.deepEqual(role.partitions.map(item => item.ref), ['sorting']);
  assert.ok(projection.topology.some(item => item.rule === 'ForkNode-one_incoming_edge'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(projection.diagram, { renderer });
    assert.match(image.svg, /Check the carrier barcode/);
    assert.match(image.svg, /data-lane-axis="column"/);
  }
});

test('changing occurrence order and layout direction preserves native flow roles', () => {
  const workspace = parcelActivityWorkspace();
  const original = project(workspace);
  details(workspace).occurrences.reverse();
  const reversed = project(workspace, { direction: 'left' });
  const sorted = values => values.toSorted((a, b) => a.element.ref.localeCompare(b.element.ref));
  assert.deepEqual(sorted(original.relationships), sorted(reversed.relationships));
  assert.deepEqual(reversed.partitions.map(item => item.partition.ref), ['sorting', 'desk']);
});

test('a view parent selects an actual membership', () => {
  const workspace = parcelActivityWorkspace();
  details(workspace).occurrences.find(item => item.id === 'scan').parent = 'desk';
  assert.throws(() => project(workspace), rejects('native-activity-partition-selection'));
});

test('unaffiliated nodes use a presentation-only lane', () => {
  const workspace = parcelActivityWorkspace();
  element(workspace, 'desk').properties.node.shift();
  const projection = project(workspace);
  const lane = projection.partitions.find(item => item.presentationOnly);
  assert.equal(lane.partition, undefined);
  assert.deepEqual(lane.nativeMembers, []);
  assert.equal(projection.nodes.find(item => item.element.ref === 'start').lane.presentationId, lane.presentationId);
  assert.deepEqual(projection.workspace.model, workspace.model);
});

test('visible flows require one visible occurrence for each endpoint', () => {
  const workspace = parcelActivityWorkspace();
  details(workspace).occurrences.find(item => item.id === 'scan').hidden = true;
  assert.throws(() => project(workspace), rejects('native-activity-endpoint-occurrence'));
});

test('the missing optional Decision input remains a recorded source limitation', () => {
  const workspace = parcelActivityWorkspace();
  element(workspace, 'fork').metaclass = 'DecisionNode';
  const projection = project(workspace);
  assert.deepEqual(projection.sourceLimitations.map(item => [item.elementId, item.code]), [
    ['fork', 'decision-node-published-source-conflict'],
  ]);
  assert.equal(projection.capabilities.fullActivityValidation, false);
});

test('multiple views use one binding snapshot and one projection budget', () => {
  const workspace = parcelActivityWorkspace();
  const one = projectNativeActivityViews(workspace, activityViews.slice(0, 1));
  const all = projectNativeActivityViews(workspace, activityViews);
  assert.deepEqual(all.views.map(view => view.viewId), ['details', 'overview']);
  assert.equal(all.views[0].workspace, all.views[1].workspace);
  assert.equal(all.views[1].partitions.length, 0);
  assert.ok(all.work.usedActivitySteps > one.work.usedActivitySteps);
  assert.throws(() => projectNativeActivityViews(workspace, activityViews, {
    maxActivitySteps: one.work.usedActivitySteps,
  }), rejects('native-activity-view-budget'));
});
