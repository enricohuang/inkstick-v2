import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeStateView, render, rendererNames, SemanticDataError } from '@inkstick/core';
import { lockerStateRef, lockerStateWorkspace, stateMachine } from '../examples/semantic/locker-state-machine.mjs';

const project = (workspace = lockerStateWorkspace(), options = {}) =>
  projectNativeStateView(workspace, 'locker', { stateMachine, ...options });
const element = (workspace, ref) => workspace.model.resources[0].elements.find(item => item.id === ref);
const rejection = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('native StateMachine Regions and history preserve qualified model identities', () => {
  const result = project();
  const machine = result.nodes.find(item => item.element.ref === 'Locker');
  assert.deepEqual(machine.regions, [lockerStateRef('Door'), lockerStateRef('Indicator')]);
  assert.equal(machine.isOrthogonal, undefined);
  const saved = result.nodes.find(item => item.element.ref === 'remember');
  assert.deepEqual(saved.region, lockerStateRef('Door'));
  assert.equal(saved.pseudostateKind, 'shallowHistory');
  assert.equal(result.diagram.nodes.find(item => item.id === saved.presentationId).kind, 'history');
  assert.ok(result.facets.some(item => item.rule === 'Region-owned' && item.sourcePath));
});

test('State captions carry actual Trigger, guard and effect identities', () => {
  const result = project();
  const opened = result.transitions.find(item => item.identity.ref === 'open');
  assert.deepEqual(opened.source, lockerStateRef('Closed'));
  assert.deepEqual(opened.target, lockerStateRef('Unlocked'));
  assert.match(opened.captions.text, /accepted\(Code accepted\) \[true\] \/ unlock door/);
  assert.deepEqual(opened.captions.effect.behavior, lockerStateRef('unlockDoor'));
  const state = result.behaviors.find(item => item.behavior.ref === 'checkLatch');
  assert.equal(state.role, 'entry');
  assert.equal(state.memberKey, 'behavior:entry');
});

test('internal transitions produce a body row with both native endpoint identities', () => {
  const result = project();
  const entry = result.transitions.find(item => item.identity.ref === 'recordAttempt');
  assert.equal(entry.presentation, 'state-body');
  assert.deepEqual(entry.source, lockerStateRef('Closed'));
  assert.deepEqual(entry.target, entry.source);
  assert.equal(result.diagram.edges.some(item => item.id === entry.presentationId), false);
  assert.ok(result.diagram.nodes.find(item => item.id === entry.presentationId).body.some(row => row.includes('count attempt')));
});

test('view order and side-by-side Regions preserve directed State transition roles', async () => {
  const workspace = lockerStateWorkspace();
  const primary = project(workspace);
  workspace.views[0].occurrences.reverse();
  const variation = project(workspace, { regionLayout: 'side-by-side', direction: 'left' });
  const roles = p => p.transitions.map(item => [item.identity.ref, item.source.ref, item.target.ref]).sort();
  assert.deepEqual(roles(variation), roles(primary));
  assert.equal(variation.diagram.nodes.find(item => item.kind === 'group').regionLayout, 'side-by-side');
  for (const renderer of rendererNames) {
    const image = await render(variation.diagram, { renderer });
    assert.equal(image.layout.separators[0].orientation, 'vertical');
    assert.match(image.svg, /check latch/);
  }
});

test('hidden endpoints and forged view parents are rejected with native diagnostics', () => {
  const missing = lockerStateWorkspace();
  missing.views[0].occurrences.find(item => item.id === 'Unlocked').hidden = true;
  assert.throws(() => project(missing), rejection('native-state-endpoint-occurrence'));
  const foreign = lockerStateWorkspace();
  foreign.views[0].occurrences.find(item => item.id === 'Unlocked').parent = 'Indicator';
  assert.throws(() => project(foreign), error => error instanceof SemanticDataError &&
    error.diagnostics.some(item => item.path.includes('parent')));
});

test('multiple initial vertices in one Region fail its pinned static constraint', () => {
  const workspace = lockerStateWorkspace();
  element(workspace, 'remember').properties.kind = ['initial'];
  assert.throws(() => project(workspace), rejection('Region-initial_vertex'));
});
