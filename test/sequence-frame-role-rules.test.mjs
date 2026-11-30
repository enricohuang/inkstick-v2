import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-frame-style-roles.json', import.meta.url), 'utf8'));

test('frame, tab, caption and operand rules resolve before layout while preserving the authored model', async () => {
  const model = parseModel(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: true });
    const [frame] = layout.frames;
    assert.equal(frame.style.cornerRadius, 9);
    assert.equal(frame.headerStyle.inherit, false);
    assert.equal(frame.headerRows[0].appearance.style.color, 'purple');
    assert.equal(frame.labelRows[0].appearance.style.color, 'darkgreen');
    assert.deepEqual(frame.guards.map(guard => guard.style.background), ['ivory', 'aliceblue']);
    assert.equal(layout.references[0].captionRows[0].appearance.style.color, 'maroon');
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('notation and diagram scopes select the displayed partition and keep inline precedence', async () => {
  const group = { type: 'group', label: 'Receive parcel',
    events: [{ type: 'message', from: 'Desk', to: 'Audit', label: 'File receipt' }] };
  const model = { ...sample, events: [group, { ...group, notation: 'partition', style: { color: 'teal' } }], styleRules: [
    { selector: { target: 'frame', diagram: 'class' }, style: { color: 'red' } },
    { selector: { target: 'frame', diagram: 'sequence', notation: 'partition' }, style: { color: 'navy', background: 'ivory' } },
  ] };
  const { layout } = await render(model);
  assert.equal(layout.frames[0].style, undefined);
  assert.deepEqual(layout.frames[1].style, { color: 'teal', background: 'ivory' });
});

test('tab paints and frame caption typography use strict rule roles', () => {
  const invalid = [
    { selector: { target: 'frame-header' }, style: { background: 'ivory' } },
    { selector: { target: 'reference-tab' }, style: { text: { color: 'teal' } } },
  ];
  for (const rule of invalid) {
    const result = validateModel({ ...sample, styleRules: [rule] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(issue => issue.path === 'styleRules.0'));
  }
});
