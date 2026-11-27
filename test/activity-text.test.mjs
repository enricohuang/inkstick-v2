import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/activity.ink', import.meta.url), 'utf8');

test('compact Activity actions lower with true initial and final node kinds', async () => {
  const model = parseText(source);
  assert.equal(model.type, 'activity');
  assert.deepEqual(model.nodes.map(({ id, kind }) => [id, kind]), [
    ['_text_initial_1', 'initial'], ['_text_action_2', 'action'], ['_text_action_3', 'action'], ['_text_final_4', 'final'],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.kind, edge.label]), [
    ['control-flow', undefined], ['control-flow', 'order confirmed'], ['control-flow', undefined],
  ]);
  assert.match((await render(model)).svg, /data-workflow-shape="final"/);
});

test('end terminates one Activity flow while Flowchart emits a labeled terminator', () => {
  const activity = parseText('diagram activity\n:Read;\nend\n:Record;');
  assert.equal(activity.nodes[1].kind, 'flow-final');
  assert.equal(activity.nodes[1].label, undefined);
  assert.equal(activity.edges.length, 1);
  const flowchart = parseText('diagram flowchart\n:Read;\nend');
  assert.equal(flowchart.nodes[1].kind, 'terminator');
  assert.equal(flowchart.nodes[1].label, 'End');
});

test('a single action can choose Activity without an explicit header', () => {
  const model = parseText(':Read the pickup code;');
  assert.equal(model.type, 'activity');
  assert.equal(model.nodes[0].kind, 'action');
});

test('colon-delimited Actor links still use the Use Case reader', () => {
  const model = parseText(':Recipient: -- (Collect parcel)');
  assert.equal(model.type, 'use-case');
  assert.equal(model.nodes[0].kind, 'actor');
});

test('an unclosed action in Activity source gives its colon location and expected token', () => {
  const result = compileText('start\n  :Read\nstop');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
  assert.deepEqual(result.diagnostics[0].expected, [';']);
});
