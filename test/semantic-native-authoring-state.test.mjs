import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, projectNativeStateView, renderNativeStateView,
  SemanticDataError, SemanticWorkspaceBindings,
} from '@inkstick/core';
import {
  lockerStateAuthoringView, lockerStateDeclarations,
} from '../examples/semantic/locker-state-authoring.mjs';

const build = () => buildNativeUmlWorkspace(lockerStateDeclarations());
const ref = (result, alias) => result.aliases.find(row => row.alias === alias).element;

test('authored Regions and contained transitions keep native owners', () => {
  const result = build();
  const ownership = new SemanticWorkspaceBindings(result.workspace).ownership();
  const open = ref(result, 'Locker::door::open');
  const sensor = ref(result, 'Locker::door::open::sensor');
  assert.deepEqual(ownership.ownerOf(sensor), open);
  assert.deepEqual(ownership.ownerOf(ref(result, 'Locker::door::open::sensor::observe')), sensor);
  const projection = projectNativeStateView(result.workspace, 'door', { stateMachine: ref(result, 'Locker') });
  assert.deepEqual(projection.nodes.find(row => row.element.ref === open.ref).regions, [sensor]);
});

test('authored transition roles retain forward Event, guard, and effect identities', () => {
  const result = build();
  const projection = projectNativeStateView(result.workspace, 'door', { stateMachine: ref(result, 'Locker') });
  const release = projection.transitions.find(row => row.identity.ref === ref(result, 'Locker::door::release').ref);
  assert.deepEqual(release.source, ref(result, 'Locker::door::closed'));
  assert.deepEqual(release.target, ref(result, 'Locker::door::open'));
  assert.deepEqual(release.captions.triggers[0].event, ref(result, 'request'));
  assert.deepEqual(release.captions.effect.behavior, ref(result, 'Locker::door::release::unlock'));
  assert.match(release.captions.text, /Unlock command.*\[true\] \/ Release latch/);
});

test('qualified state authoring refuses a non-Event Trigger target at the declaration', () => {
  const input = lockerStateDeclarations();
  input.declarations[0].regions[0].transitions[1].triggers[0].event = 'Locker';
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'native-authoring-reference-kind' &&
    error.diagnostics[0].path.endsWith('/triggers/0/event'));
});

test('the finite State builder reports submachine and protocol forms as unsupported', () => {
  const input = lockerStateDeclarations();
  const machine = input.declarations[0];
  machine.regions[0].vertices[2].submachine = 'Locker';
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'native-authoring-state-expansion');
  delete machine.regions[0].vertices[2].submachine;
  machine.kind = 'protocol-state-machine';
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'native-authoring-state-kind');
});

test('both State renderers show nested Regions and passive internal behavior rows', async () => {
  const { workspace, stateMachine } = lockerStateAuthoringView();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeStateView(workspace, 'door', { stateMachine, renderer });
    const internal = projection.transitions.find(row => row.presentation === 'state-body');
    assert.deepEqual(internal.source, internal.target);
    assert.ok(projection.diagram.nodes.find(row => row.id === internal.presentationId)
      .body.some(text => text.includes('Record attempt')));
    assert.match(image.svg, /Parcel sensor/);
    assert.match(image.svg, /Check latch/);
  }
});
