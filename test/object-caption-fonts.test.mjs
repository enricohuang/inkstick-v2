import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/object-caption-fonts.ink', import.meta.url), 'utf8');

test('both Object font spellings target the same model surfaces and retain declaration order', () => {
  for (const [first, second] of [['ObjectFontColor', 'ObjectAttributeFontColor'],
    ['ObjectAttributeFontColor', 'ObjectFontColor']]) {
    const source = `skinparam ${first} red\nskinparam ${second} blue\nobject Cart {\n status = queued\n}`;
    const result = compileText(source);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.deepEqual(result.input.styleRules.map(rule => [rule.selector.target, rule.selector.kind, rule.selector.notation,
      rule.style.text.color]), [
      ['node-header', 'object', 'classifier-box', '#ff0000'], ['node-member', 'object', 'classifier-box', '#ff0000'],
      ['node-header', 'object', 'classifier-box', '#0000ff'], ['node-member', 'object', 'classifier-box', '#0000ff'],
    ]);
  }
  const nested = compileText('skinparam object<<Transit>> {\n attribute {\n  FontName Monospaced\n }\n}\nobject Cart <<Transit>>');
  assert.ok(nested.ok, JSON.stringify(nested.diagnostics));
  assert.equal(nested.input.styleRules[0].selector.stereotype, 'Transit');
  assert.deepEqual(nested.sourceMap['styleRules.1.style.text.font'], { line: 3, column: 12 });
});

test('winning Object size overflows are consumed by an ordinary heading, even without slots', () => {
  const setting = 'skinparam ObjectAttributeFontSize 2147483648\n';
  const active = compileText(setting + 'object Cart');
  assert.ok(!active.ok);
  assert.deepEqual(active.diagnostics[0].location, { line: 1, column: 1 });
  assert.match(active.diagnostics[0].message, /32-bit integer range/);
  for (const body of ['class Cart', 'map Cart {\n status => queued\n}', 'skinparam ObjectFontSize 20\nobject Cart']) {
    const dormant = compileText(setting + body);
    assert.ok(dormant.ok);
    assert.match(dormant.diagnostics[0].message, /unused or replaced/);
  }
});

test('both backends style Object headings and slots with the captured font', async () => {
  for (const renderer of rendererNames) {
    const result = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const text = new Map(Array.from(xml.getElementsByTagName('text')).map(node => [node.textContent, node]));
    for (const caption of ['Active cart', 'status = queued']) {
      const node = text.get(caption);
      assert.ok(node, caption);
      assert.equal(node.getAttribute('font-size'), '22');
      assert.equal(node.getAttribute('font-family'), 'Inkstick Mono');
      assert.equal(node.getAttribute('fill'), '#00008b');
    }
    for (const caption of ['Manifest', 'Archive', 'archived', '«Transit»'])
      assert.notEqual(text.get(caption).getAttribute('font-size'), '22');
  }
});
