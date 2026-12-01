import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-activity-diamond-font.ink', import.meta.url), 'utf8');

test('the compact font declarations create located Decision and Merge caption rules', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.styleRules.map(rule => [rule.selector.target, rule.selector.kind, rule.style.text]), [
    ['node-header', 'decision', { size: 22 }], ['node-header', 'merge', { size: 22 }],
    ['node-header', 'decision', { color: '#00008b' }], ['node-header', 'merge', { color: '#00008b' }],
    ['node-header', 'decision', { font: 'mono' }], ['node-header', 'merge', { font: 'mono' }],
  ]);
  assert.deepEqual(result.sourceMap['styleRules.2.style.text.color'], { line: 4, column: 20 });
  const nested = compileText('skinparam activity {\n Diamond {\n  FontSize 23\n }\n}\n' +
    'start\nif (Hold?) then (yes)\n :Queue;\nendif\nstop');
  assert.ok(nested.ok, JSON.stringify(nested.diagnostics));
  assert.equal(nested.input.styleRules[0].style.text.size, 23);
});

test('the font overflow is located only when a surviving predicate consumes it', () => {
  const body = 'start\nif (Pending?) then (wait)\n :Queue;\nendif\nstop';
  const setting = 'skinparam ActivityDiamondFontSize 2147483648\n';
  const active = compileText(setting + body);
  assert.ok(!active.ok);
  assert.equal(active.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(active.diagnostics[0].location, { line: 1, column: 1 });
  const replaced = compileText(setting + 'skinparam ActivityDiamondFontSize 16\n' + body);
  assert.ok(replaced.ok);
  assert.match(replaced.diagnostics[0].message, /unused or replaced/);
  const qualified = compileText(setting.replace('Size ', 'Size<<Marked>> ') + body);
  assert.ok(qualified.ok);
  assert.match(qualified.diagnostics[0].message, /unused or replaced/);
  const classic = compileText(setting + '(*) --> "Queue"\n"Queue" --> (*)');
  assert.ok(classic.ok);
  assert.equal(classic.input.styleRules, undefined);
  assert.match(classic.diagnostics[0].message, /outside modern Activity/);
});

test('both backends draw the readable predicate separately from action and guard text', async () => {
  for (const renderer of rendererNames) {
    const result = await render(example, { renderer });
    const doc = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const captions = new Map(Array.from(doc.getElementsByTagName('text')).map(node => [node.textContent, node]));
    const predicate = captions.get('Needs seal?');
    assert.equal(predicate.getAttribute('font-size'), '22');
    assert.equal(predicate.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(predicate.getAttribute('fill'), '#00008b');
    for (const adjacent of ['Check seal number', 'inspect', 'queue'])
      assert.notEqual(captions.get(adjacent).getAttribute('font-family'), 'Inkstick Mono');
  }
});
