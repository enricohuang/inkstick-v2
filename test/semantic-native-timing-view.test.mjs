import assert from 'node:assert/strict';
import test from 'node:test';
import { projectNativeTimingView, render, SemanticDataError } from '@inkstick/core';
import { interaction, interactionRef, lockerTimingViewWorkspace } from '../examples/semantic/locker-timing-view.mjs';

const project = (workspace = lockerTimingViewWorkspace(), options = {}) =>
  projectNativeTimingView(workspace, 'pickup-timing', { interaction, ...options });
const data = workspace => workspace.views[0].timingView;
const record = (workspace, ref) => workspace.model.resources[0].elements.find(item => item.id === ref);
const diagnostic = (code, category = 'invalid-model') => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && item.category === category && item.path && item.hint);

test('native Timing expresses a short relative window while retaining very large exact sample values', () => {
  const result = project();
  assert.equal(result.geometry.origin.text, '9007199254740993.000');
  assert.equal(result.geometry.coordinateSystem, 'relative-to-view-window');
  assert.equal(result.diagram.duration, 10);
  assert.deepEqual(result.samples.map(sample => sample.position), [1, 3.5, 4.125, 7, 1]);
  assert.equal(result.samples[2].at.text, '9007199254740997.125');
  assert.ok(result.diagram.timeTicks.some(tick => tick.at === 4.125 && tick.label === '9007199254740997.125'));
  assert.deepEqual(result.messages[0].receive.point, interactionRef('requestReceive'));
});

test('a point invariant stays a note until the view explicitly binds a positive segment', () => {
  const workspace = lockerTimingViewWorkspace();
  const brief = project(workspace);
  const door = brief.diagram.tracks.find(track => track.label === 'Door controller');
  assert.deepEqual(door.initial, { kind: 'gap' });
  assert.deepEqual(door.changes.map(item => item.at), [4.125, 7]);
  assert.deepEqual(door.changes[1].state, { kind: 'gap' });
  assert.deepEqual(brief.segments[0].invariant, interactionRef('CodeChecked'));
  assert.equal(brief.segments[0].caption, 'code verified');
  delete data(workspace).segments;
  const point = project(workspace);
  assert.ok(point.diagram.tracks.every(track => track.changes.length === 0));
  assert.ok(point.diagram.notes.some(note => note.label.startsWith('code verified @ ')));
});

test('closed interval and observation values preserve native endpoints and exact displayed length', () => {
  const result = project();
  const bound = result.constraints[0];
  assert.equal(bound.valueSource, 'view-samples');
  assert.equal(bound.displayValue.text, '25e-1');
  assert.deepEqual(bound.native.interval, interactionRef('ResponseInterval'));
  assert.deepEqual(bound.native.firstEvents, [false, true]);
  assert.deepEqual(result.observations[0].displayValue, bound.displayValue);
  assert.deepEqual(result.observations[1].from.point, interactionRef('requestSend'));
});

test('exact aliases and native order refuse contradictory sample assignments', () => {
  const workspace = lockerTimingViewWorkspace();
  data(workspace).samples.find(sample => sample.id === 'observedSend').at = '9007199254740994.001';
  assert.throws(() => project(workspace), diagnostic('native-timing-event-assignment'));
  data(workspace).samples.find(sample => sample.id === 'observedSend').at = '9007199254740994.000';
  data(workspace).samples.find(sample => sample.id === 'requestArrives').at = '9007199254740993.500';
  assert.throws(() => project(workspace), diagnostic('native-timing-native-order'));
});

test('invalid or symbolic closed bounds cannot publish numeric Timing views', () => {
  const workspace = lockerTimingViewWorkspace();
  record(workspace, 'MaximumValue').properties.value = [{ real: '2.49' }];
  assert.throws(() => project(workspace), diagnostic('native-timing-bound-violation'));
  record(workspace, 'Maximum').properties = { observation: [{ ref: 'Elapsed' }] };
  workspace.model.resources[0].elements = workspace.model.resources[0].elements.filter(item => item.id !== 'MaximumValue');
  assert.throws(() => project(workspace), diagnostic('native-timing-symbolic-plot', 'inconclusive'));
});

test('a hidden actual event or unsupported Timing carrier refuses with the original path', () => {
  const workspace = lockerTimingViewWorkspace();
  workspace.views[0].occurrences.push({ id: 'hidden-receiver', element: interactionRef('requestReceive'), hidden: true });
  assert.throws(() => project(workspace), diagnostic('native-timing-hidden-element'));
  workspace.views[0].occurrences.pop();
  data(workspace).version = 2;
  assert.throws(() => project(workspace), diagnostic('native-timing-view-version', 'unsupported-capability'));
});

test('both measured backends paint native Time/Duration labels and explicit gaps', async () => {
  const result = project();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(result.diagram, { renderer });
    assert.match(svg, /9007199254740997\.125/);
    assert.match(svg, /data-timing-note-shape="plain"/);
    assert.match(svg, /data-timing-trace="gap"/);
    assert.equal(layout.constraints.length, 3);
    assert.equal(new Set(layout.constraints.map(item => item.y)).size, 3);
    assert.ok(layout.messages[0].from.x < layout.messages[0].to.x);
  }
});
