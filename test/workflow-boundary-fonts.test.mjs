import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/workflow-boundary-fonts.ink', import.meta.url), 'utf8');

test('legacy partition and lane font controls address separate canonical caption scopes', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules.filter(rule => rule.selector.workflowScope);
  assert.deepEqual(rules.map(rule => [rule.selector.target, rule.selector.workflowScope, rule.style.text]), [
    ['node-header', 'partition', { color: '#00008b' }],
    ['node-header', 'partition', { size: 19 }],
    ['node-header', 'lane', { color: '#006400' }],
    ['node-header', 'lane', { size: 21 }],
  ]);
  assert.deepEqual(result.sourceMap['styleRules.3.style.text.size'], { line: 6, column: 17 });
});

test('the winning visible workflow scope consumes a font size overflow', () => {
  const partition = 'start\npartition Intake {\n :Receive;\n}\nstop';
  const large = 'skinparam PartitionFontSize 2147483648\n';
  const visible = compileText(large + partition);
  assert.ok(!visible.ok);
  assert.match(visible.diagnostics[0].message, /signed 32-bit integer range/);
  const replaced = compileText(large + 'skinparam PartitionFontSize 21\n' + partition);
  assert.ok(replaced.ok);
  assert.match(replaced.diagnostics[0].message, /unused or replaced/);
  const inactive = compileText(large + 'class Dispatch');
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules, undefined);
  assert.match(inactive.diagnostics[0].message, /outside modern Activity/);
});

test('both drawing styles measure and paint local partition and lane headings independently', async () => {
  for (const renderer of rendererNames) {
    const result = await render(example, { renderer });
    const document = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const labels = new Map(Array.from(document.getElementsByTagName('text')).map(node => [node.textContent, node]));
    for (const [label, size, color] of [['Seal check', '19', '#00008b'], ['Inbound queue', '21', '#006400'],
      ['Completed queue', '21', '#006400']]) {
      const node = labels.get(label);
      assert.ok(node, label);
      assert.equal(node.getAttribute('font-size'), size, label);
      assert.equal(node.getAttribute('fill'), color, label);
    }
    assert.notEqual(labels.get('Verify code').getAttribute('font-size'), '19');
  }
});
