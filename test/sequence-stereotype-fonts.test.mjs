import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-sequence-stereotype-fonts.ink', import.meta.url), 'utf8');

test('nested Sequence stereotype font fields retain their own positions and consumers', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules;
  assert.ok(rules.every(rule => rule.selector.target === 'participant-stereotype' && rule.selector.diagram === 'sequence'));
  assert.deepEqual(rules.map(rule => rule.style.text), [{ font: 'mono' }, { size: 21 }, { color: '#00008b' }]);
  assert.equal(rules[2].selector.stereotypeCase, 'insensitive');
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.font'], { line: 4, column: 14 });
});

test('legacy stereotype typography keeps numeric and style fallbacks located', () => {
  const result = compileText('skinparam SequenceStereotypeFontStyle bolditalic\n' +
    'skinparam SequenceStereotypeFontSize -21\nparticipant Gate <<Entry>>\nGate -> Dock : scan');
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules.map(rule => rule.style.text), [{ bold: false, italic: false }, { size: 21 }]);
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.line]), [['text-style-noop', 1], ['text-style-noop', 2]]);
  assert.match(result.diagnostics[0].message, /numeric weight clamping/);
  assert.match(result.diagnostics[1].message, /signs, decimal points, quotes and units/);
});

test('both backends reuse the measured stereotype font in headers and footboxes', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const runs = Array.from(xml.getElementsByTagName('text'));
    const desktops = runs.filter(node => node.textContent === '«Desktop»');
    assert.equal(desktops.length, 2);
    assert.ok(desktops.every(node => node.getAttribute('fill') === '#00008b'));
    for (const caption of ['«Desktop»', '«Staff»']) {
      const labels = runs.filter(node => node.textContent === caption);
      assert.equal(labels.length, 2);
      assert.ok(labels.every(node => node.getAttribute('font-size') === '21' && node.getAttribute('font-family') === 'Inkstick Mono'));
    }
    for (const caption of ['Check station', 'scan parcel'])
      assert.notEqual(runs.find(node => node.textContent === caption).getAttribute('font-family'), 'Inkstick Mono');
  }
});
