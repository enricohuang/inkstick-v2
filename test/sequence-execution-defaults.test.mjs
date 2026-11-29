import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-execution-defaults.json', import.meta.url), 'utf8'));
const color = '#245b70', first = '#d1ece2', second = '#ead5c1';
const shapes = ({ svg }) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-execution') === 'Tray');

test('the builder accepts participant execution fill and validates its paint-only shape', () => {
  const executionStyle = { background: first };
  const builder = diagram('sequence').participant('Desk').participant('Tray', 'Tray', { executionStyle });
  builder.message('Desk', 'Tray', 'Request authorization').activate('Tray').message('Tray', 'Desk', 'Authorized', { kind: 'reply' }).deactivate('Tray');
  assert.deepEqual(builder.build().participants[1].executionStyle, executionStyle);
  const invalid = { ...example, participants: [{ id: 'Desk' }, { id: 'Tray', executionStyle: { text: { size: 22 } } }] };
  assert.equal(validateModel(invalid).ok, false);
});

for (const renderer of rendererNames) {
  test(`${renderer} retains execution defaults across a delay and logical page break`, async () => {
    const result = await render(example, { renderer });
    assert.deepEqual(result.layout.executions.map(span => span.style), [
      { color, width: 2, background: first }, { color, width: 2, background: second },
    ]);
    const before = shapes(renderPageFromResult(result, 1)), after = shapes(renderPageFromResult(result, 2));
    assert.equal(before.length, 1);
    assert.match(before[0].toString(), new RegExp(first));
    assert.equal(after.length, 2);
    assert.ok(after[0].toString().includes(first) && after[1].toString().includes(second));
  });

  test(`${renderer} keeps the caller's activation stroke when a later pattern replaces an inherited dash`, async () => {
    const model = { ...example, styleRules: [{ selector: { target: 'execution' }, style: { dash: [6, 2, 3, 2], width: 2 } }],
      events: example.events.map((event, index) => index === 1 ? { ...event, style: { line: 'solid', color } } : event) };
    const result = await render(model, { renderer });
    assert.deepEqual(result.layout.executions[0].style, { line: 'solid', color, background: first, width: 2 });
    assert.ok(!shapes(result)[0].toString().includes('stroke-dasharray'));
  });
}

test('portable drawing XMI preserves authoring defaults and native execution counts', () => {
  const result = exportXmi(example, { metadata: false });
  assert.equal(result.messageCount, 4);
  assert.deepEqual(result.model.participants[1].executionStyle, { background: first });
  assert.equal(result.model.events[1].style, undefined);
});
