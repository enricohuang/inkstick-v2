import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/workflow-default-font-size.ink', import.meta.url), 'utf8');

test('direct and nested workflow size defaults feed the role cascade in physical order', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.styleRules.filter(rule => rule.selector.target === 'node-header')
    .map(rule => [rule.selector.kind, rule.style.text.size]), [[undefined, 23], ['decision', 27], ['merge', 27]]);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.size'], { line: 3, column: 12 });
  const classic = compileText('skinparam DefaultFontSize 21\n(*) --> "Inspect"\n"Inspect" --> (*)');
  assert.ok(classic.ok, JSON.stringify(classic.diagnostics));
  assert.equal(classic.input.styleRules.find(rule => rule.selector.target === 'node-header').style.text.size, 21);
});

test('only the active global default is consumed on a sheet with no caption', () => {
  const large = 'skinparam DefaultFontSize 2147483648\n';
  const bare = compileText(large + 'start\nstop');
  assert.ok(!bare.ok);
  assert.equal(bare.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(bare.diagnostics[0].location, { line: 1, column: 1 });
  const replaced = compileText(large + 'skinparam DefaultFontSize 20\nstart\n:Scan;\nstop');
  assert.ok(replaced.ok);
  assert.match(replaced.diagnostics[0].message, /matching text surface/);
});

test('both renderers use the default for actions and guards and respect a later predicate size', async () => {
  for (const renderer of rendererNames) {
    const source = await render(example, { renderer });
    const doc = new DOMParser().parseFromString(source.svg, 'image/svg+xml');
    const sizes = new Map(Array.from(doc.getElementsByTagName('text')).map(node => [node.textContent, node.getAttribute('font-size')]));
    assert.equal(sizes.get('Release ready?'), '27');
    assert.equal(sizes.get('Hand over the parcel'), '23');
    assert.equal(sizes.get('carry'), '23');
    const later = await render(example.replace('skinparam ActivityDiamondFontSize 27', 'skinparam ActivityDiamondFontSize 27\nskinparam DefaultFontSize 24'), { renderer });
    const laterXml = new DOMParser().parseFromString(later.svg, 'image/svg+xml');
    const size = Array.from(laterXml.getElementsByTagName('text')).find(node => node.textContent === 'Release ready?');
    assert.equal(size.getAttribute('font-size'), '24');
  }
});
