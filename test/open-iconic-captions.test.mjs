import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { diagram, getRenderingBackend, parseRichText, render, rendererNames, richPlainText, validate } from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

const example = JSON.parse(readFileSync(new URL('../examples/open-iconic-captions.json', import.meta.url), 'utf8'));

test('an inline icon retains its source offset, link style and reference after serialization', () => {
  const caption = 'Use [[https://example.org/arrival{Checklist} Gate <&check*0.5>]]';
  const run = parseRichText(caption).runs.find(run => run.icon);
  assert.deepEqual(run.icon, { name: 'check', scale: 0.5 });
  assert.equal(run.offset, caption.indexOf('<&check'));
  assert.equal(run.style.tooltip, 'Checklist');
  assert.equal(richPlainText(caption), 'Use Gate ');
  assert.deepEqual(parseRichText(serializeRichRuns([run])).runs[0].icon, run.icon);
});

test('located icon warnings apply only to actual caption objects', () => {
  const checked = validate('title Gate <&Check>\nclass Depot');
  assert.equal(checked.ok, true);
  assert.equal(checked.diagnostics[0].code, 'rich-icon-missing');
  assert.deepEqual(checked.diagnostics[0].location, { line: 1, column: 12 });
  assert.deepEqual(validate('title\n<code>\n<&Check>\n</code>\nend title\nclass Depot').diagnostics, []);
  assert.equal(validate('title Gate <&check*10000>\nclass Depot').diagnostics[0].code, 'text-unsupported');
});

for (const renderer of rendererNames) {
  test(`${renderer} measures icon clearance and embeds the linked tinted drawing once`, async () => {
    const width = getRenderingBackend(renderer, 'creole').text.measure('<size:18><&check*.75></size>');
    assert.equal(width, 11);
    const { svg } = await render(example, { renderer, metadata: false });
    assert.equal((svg.match(/data-sprite-definition="openiconic:check"/g) ?? []).length, 1);
    assert.equal((svg.match(/data-icon="check"/g) ?? []).length, 2);
    assert.match(svg, /<a href="https:\/\/example\.org\/dispatch"[^>]*><title>Dispatch checklist<\/title><use[^>]*data-icon="check"[^>]*scale\(1\.125 1\.125\)/);
    const blank = diagram('class', { textFormat: 'creole' }).class('Dispatch', 'Ready <&check*0>');
    assert.doesNotMatch((await render(blank, { renderer })).svg, /data-icon="check"/);
  });
}
