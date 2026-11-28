import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNativeUmlWorkspace, projectNativeTimingView, renderNativeTimingView, SemanticDataError } from '@inkstick/core';
import {
  parcelTimingAuthoringView, parcelTimingDeclarations,
} from '../examples/semantic/parcel-timing-authoring.mjs';

const diagnose = code => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && item.path);
const project = (input = parcelTimingDeclarations()) => {
  const { workspace, aliases } = buildNativeUmlWorkspace(input);
  return projectNativeTimingView(workspace, 'intake-time', { interaction: aliases.find(row => row.alias === 'Intake').element });
};

test('authored Timing view retains exact sample values and relative geometry', () => {
  const result = project();
  assert.equal(result.geometry.origin.text, '9007199254741010.0');
  assert.deepEqual(result.samples.map(row => row.position), [1, 3.5, 6.125]);
  assert.equal(result.samples[2].at.text, '9007199254741016.125');
  assert.equal(result.segments[0].caption, '"Recorded"');
  assert.deepEqual(result.messages[0].receive.point, result.samples[1].point);
});

test('native Duration roles and exact closed bounds remain distinct from the display sample pair', () => {
  const result = project();
  const [constraint] = result.constraints;
  assert.deepEqual(constraint.native.events.map(event => event.element), result.samples.slice(0, 2).map(sample => sample.point));
  assert.equal(constraint.native.firstEventOrder, 'native-unordered');
  assert.deepEqual(constraint.native.firstEvents, [false, true]);
  assert.equal(constraint.native.minimum.literal.text, '2.125');
  assert.equal(constraint.native.maximum.literal.text, '3.0');
  assert.deepEqual(constraint.displayValue, result.observations.find(row => row.native.metaclass === 'DurationObservation').displayValue);
});

test('Timing declarations refuse duplicate firstEvent facts and non-expression interval ends', () => {
  const input = parcelTimingDeclarations();
  input.declarations[2].firstEvents = [true, true];
  assert.throws(() => buildNativeUmlWorkspace(input), diagnose('native-property-unique'));
  input.declarations[2].firstEvents = [true, false];
  input.declarations[5].interval.minimum = 'Intake';
  assert.throws(() => buildNativeUmlWorkspace(input), error => diagnose('native-authoring-reference-kind')(error) &&
    error.diagnostics[0].path === '/declarations/5/interval/minimum');
});

test('Timing view intent and the projected sample window keep located refusals', () => {
  const input = parcelTimingDeclarations();
  input.views[0].kind = 'sequence';
  assert.throws(() => buildNativeUmlWorkspace(input), diagnose('native-authoring-timing-view-family'));
  input.views[0].kind = 'timing';
  input.views[0].timingView.samples[2].at = '9007199254741019';
  assert.throws(() => project(input), diagnose('native-timing-sample-window'));
  input.views[0].timingView.samples[2].at = '9007199254741016.125';
  input.declarations[4].expression.value.value = '2.49';
  assert.throws(() => project(input), diagnose('native-timing-bound-violation'));
});

test('both Timing renderers paint exact authored ticks and deliberate gaps', async () => {
  const { workspace, interaction } = parcelTimingAuthoringView();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image } = await renderNativeTimingView(workspace, 'intake-time', { interaction, renderer });
    assert.match(image.svg, /9007199254741016\.125/);
    assert.match(image.svg, /data-timing-trace="gap"/);
    assert.equal(image.layout.constraints.length, 3);
  }
});
