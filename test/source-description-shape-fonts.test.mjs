import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-description-shape-fonts.ink', import.meta.url), 'utf8');
const body = 'node Warehouse\nactor Coordinator <<Audit>>\nWarehouse -- Coordinator';

test('shape font aliases compile graph scopes and keep their physical value origins', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  const rules = result.input.styleRules;
  const queue = rules.findIndex(rule => rule.selector.descriptionShape === 'queue' && rule.style.text?.font === 'mono');
  assert.ok(queue >= 0);
  assert.deepEqual(result.sourceMap['styleRules.' + queue + '.style.text.font'], { line: 6, column: 12 });
  assert.ok(rules.some(rule => rule.selector.target === 'node-header' && rule.selector.kind === 'actor'));
  assert.ok(rules.some(rule => rule.selector.target === 'node-header' && rule.selector.descriptionShape === 'actor'));
  assert.ok(rules.some(rule => rule.selector.target === 'participant' && rule.selector.kind === 'actor'));
  const qualified = compileText('skinparam ActorFontColor<<audit>> #28546d\n' + body);
  assert.ok(qualified.ok, JSON.stringify(qualified.diagnostics));
  assert.ok(qualified.input.styleRules.every(rule => rule.selector.stereotypeCase === 'insensitive'));
});

test('only the winning graph caption size can make an overflow active', () => {
  const active = compileText('skinparam ActorFontSize 2147483648\n' + body);
  assert.equal(active.ok, false);
  assert.ok(active.diagnostics.some(row => row.code === 'text-syntax' && row.location?.line === 1));
  for (const directives of [
    'skinparam QueueFontSize 2147483648',
    'skinparam ActorFontSize<<Other>> 2147483648',
    'skinparam ActorFontSize 2147483648\nskinparam ActorFontSize 22',
  ]) {
    const unused = compileText(directives + '\n' + body);
    assert.ok(unused.ok, JSON.stringify(unused.diagnostics));
    assert.ok(unused.diagnostics.some(row => row.code === 'text-style-noop' && row.location?.line === 1));
  }
});

for (const renderer of rendererNames) {
  test(renderer + ' draws shape fonts on graph captions through the measured view', async () => {
    const { svg } = await render(source, { renderer });
    const text = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
    const coordinator = text.find(row => row.textContent === 'Shift coordinator');
    const queue = text.find(row => row.textContent === 'Inspection queue');
    assert.equal(coordinator.getAttribute('fill'), '#28546d');
    assert.equal(queue.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(queue.getAttribute('font-size'), '22');
  });
}
