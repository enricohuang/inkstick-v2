import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-tab-stops.ink', import.meta.url), 'utf8');
const fields = result => (result.input.styleRules ?? []).flatMap((rule, index) => rule.style.text?.tabSize !== undefined
  ? [{ position: result.sourceMap[`styleRules.${index}.style.text.tabSize`], value: rule.style.text.tabSize, selector: rule.selector }] : []);

test('global source tab size retains its value location and affects only the measured roles', async () => {
  const compiled = compileText(example);
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.nodes[0].label, 'Bay\tCargo');
  const rules = fields(compiled);
  assert.ok(rules.some(rule => rule.selector.target === 'node-member' && rule.selector.kind === 'class'));
  assert.ok(rules.some(rule => rule.selector.target === 'track' && rule.selector.diagram === 'timing'));
  assert.ok(rules.every(rule => rule.value === 4 && rule.position.line === 3 && rule.position.column === 19));
  for (const renderer of rendererNames) {
    const a = await render(example, { renderer });
    const b = await render(example.replace('tabSize 4', 'tabSize 6'), { renderer });
    const gap = svg => {
      const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const glyphs = Array.from(xml.getElementsByTagName('text'));
      const position = word => Number(/translate\(([-\d.]+)/.exec(glyphs.find(g => g.textContent === word).getAttribute('transform'))[1]);
      return position('Cargo') - position('Bay');
    };
    assert.ok(gap(a.svg) > 0 && gap(b.svg) > gap(a.svg));
  }
});

test('fallbacks keep eight stops and the final active value owns overflow', () => {
  const source = 'class "Load\\tLine" as Manifest';
  const diagnosed = compileText('skinparam tabSize -2\n' + source);
  assert.equal(diagnosed.ok, true);
  assert.ok(fields(diagnosed).every(part => part.value === 8));
  assert.match(diagnosed.diagnostics[0].message, /eight-column fallback/);
  const bad = compileText('skinparam tabSize 2147483648\n' + source);
  assert.equal(bad.ok, false);
  assert.match(bad.diagnostics[0].message, /signed 32-bit integer range/);
  const overwritten = compileText('skinparam tabSize 2147483648\nskinparam tabSize 3\n' + source);
  assert.equal(overwritten.ok, true);
  assert.equal(fields(overwritten).at(-1).value, 3);
  for (const setting of ['skinparam ClassTabSize 2', '<style>\nclass {\nTabSize 2\n}\n</style>']) {
    const result = compileText(setting + '\n' + source);
    assert.equal(result.ok, true);
    assert.deepEqual(fields(result), []);
    assert.ok(result.diagnostics.some(row => row.message.includes('no native effect')));
  }
  assert.equal(compileText('skinparam tabSize 2147483648\nA -> B : Receipt').ok, true);
});
