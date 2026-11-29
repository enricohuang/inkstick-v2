import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-caption-alignment-default.json', import.meta.url), 'utf8'));
const captionX = (drawing, id) => {
  const svg = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
  const groups = Array.from(svg.getElementsByTagName('g'));
  const group = groups.find(node => node.getAttribute('data-message') === id);
  const text = Array.from(group.getElementsByTagName('text')).find(node => node.getAttribute('aria-hidden') !== 'true');
  return Number(text.getAttribute('x'));
};

for (const renderer of rendererNames) {
  test(`${renderer} carries the diagram alignment onto later pages and respects message overrides`, async () => {
    const options = { renderer, metadata: false };
    const whole = await render(sample, options);
    const selected = renderPageFromResult(whole, 2);
    const left = selected.layout.lifelines[0].x + 8;
    assert.equal(captionX(whole, 'request'), left);
    assert.ok(captionX(selected, 'reply') > left);
    assert.equal(captionX(selected, 'reply'), captionX(whole, 'reply'));
    assert.equal(captionX(selected, 'archive'), left);
    assert.equal(captionX(selected, 'sign'), left);
    assert.deepEqual(selected.layout.rows.map(row => [row.event.from, row.event.to]), Array.from({ length: 3 }, () => ['Tray', 'Desk']));
  });

  test(`${renderer} keeps the omitted diagram alignment equivalent to explicit center`, async () => {
    const options = { renderer, metadata: false };
    const implicit = { ...sample, messageLabelAlignment: undefined };
    const center = { ...sample, messageLabelAlignment: 'center' };
    assert.equal((await render(implicit, options)).svg, (await render(center, options)).svg);
  });
}

test('the diagram-wide setting is typed model data and survives drawing XMI', () => {
  const model = diagram('sequence', { messageLabelAlignment: 'target' })
    .participant('Desk').participant('Tray').message('Desk', 'Tray', 'File receipt').build();
  const xmi = exportXmi(model);
  assert.equal(xmi.model.messageLabelAlignment, 'target');
  const invalid = validateModel({ ...model, messageLabelAlignment: 'middle' });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].path, 'messageLabelAlignment');
});
