import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportXmi, render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-message-rules.json', import.meta.url), 'utf8'));
const groups = drawing => Array.from(new DOMParser().parseFromString(drawing.svg, 'image/svg+xml').getElementsByTagName('g'));
const message = (drawing, id) => groups(drawing).find(group => group.getAttribute('data-message') === id);

for (const renderer of rendererNames) {
  test(`${renderer} merges a rule's measured type, scalar pen and end-relative label on the selected page`, async () => {
    const drawing = await render(sample, { renderer, metadata: false });
    const selected = renderPageFromResult(drawing, 2);
    const group = message(selected, 'filed');
    const path = Array.from(group.getElementsByTagName('path')).find(path => path.hasAttribute('stroke-dasharray'));
    assert.equal(path.getAttribute('stroke-dasharray'), '6 3 2 1');
    assert.equal(path.getAttribute('stroke-width'), '2.5');
    assert.equal(path.getAttribute('stroke'), '#316879');
    const row = selected.layout.rows[0];
    assert.equal(row.event.style.messageLabelAlignment, 'target');
    assert.deepEqual(row.event.style.text, { size: 17, font: 'mono' });
    assert.equal(row.event.style.line, undefined);
    assert.deepEqual([row.event.from, row.event.to, row.event.kind], ['Tray', 'Desk', 'reply']);
    assert.ok(Array.from(group.getElementsByTagName('text')).some(text => text.getAttribute('font-family') === 'Inkstick Mono'));
  });

  test(`${renderer} uses a matching rule before measuring a created and later destroyed participant`, async () => {
    const events = [
      { type: 'message', id: 'open', from: 'Desk', to: 'Tray', label: 'Open the tray', lifecycle: 'create' },
      { type: 'message', id: 'shut', from: 'Desk', to: 'Tray', label: 'Close the tray', lifecycle: 'destroy', style: { hidden: true } },
    ];
    const rules = [{ selector: { target: 'message', id: 'open' }, style: { text: { size: 20 } } }];
    const drawing = await render({ ...sample, events, styleRules: rules }, { renderer, metadata: false });
    assert.equal(message(drawing, 'shut').getElementsByTagName('*').length, 0);
    assert.equal(drawing.layout.destructions[0].y, drawing.layout.rows[1].y);
    assert.ok(groups(drawing).some(group => group.getAttribute('data-sequence-destruction') === 'Tray'));
  });
}

test('message styles filter scope without rewriting the canonical rule or source row', async () => {
  const checked = validateModel(sample);
  assert.ok(checked.ok);
  const ordinal = { selector: { target: 'message', diagram: 'class' }, style: { color: '#ff0022' } };
  const model = { ...sample, styleRules: [...sample.styleRules, ordinal] };
  const view = await render(model, { metadata: false });
  assert.ok(message(view, 'request').getElementsByTagName('text').length > 0);
  assert.doesNotMatch(view.svg, /#ff0022/);
  const xmi = exportXmi(model);
  assert.equal(xmi.model.events[0].style, undefined);
  assert.deepEqual(xmi.model.styleRules, model.styleRules);
});

test('caption block alignment belongs to message and element style rules', () => {
  const rule = { selector: { target: 'divider' }, style: { messageLabelAlignment: 'target' } };
  const checked = validateModel({ ...sample, styleRules: [rule] });
  assert.equal(checked.ok, false);
  assert.ok(checked.diagnostics.some(diagnostic => diagnostic.path.startsWith('styleRules.0')));
});

test('hidden belongs to inline message appearance', () => {
  const rule = { selector: { target: 'message' }, style: { hidden: true } };
  assert.equal(validateModel({ ...sample, styleRules: [rule] }).ok, false);
});
