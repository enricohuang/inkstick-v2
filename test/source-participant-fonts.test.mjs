import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = readFileSync(new URL('../examples/source-participant-fonts.ink', import.meta.url), 'utf8');
const message = 'participant Desk <<Audit>>\nactor Lead\nDesk -> Lead : Dispatch';
const compile = directives => compileText(directives + '\n' + message);

test('flat participant and stereotype aliases retain physical values and separate selectors', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.styleRules.slice(0, 2).map(({ selector, style }) => [selector.target, selector.kind, style.text.font]), [
    ['participant', 'participant', 'mono'], ['participant-stereotype', 'participant', 'mono'],
  ]);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.font'], { line: 3, column: 31 });
  const qualified = compile('skinparam ParticipantFontColor<<audit>> #28546d');
  assert.ok(qualified.ok);
  assert.ok(qualified.input.styleRules.every(rule => rule.selector.stereotypeCase === 'insensitive'));
});

test('nested styles preserve their scope and numeric fallback', () => {
  const sequence = compile('skinparam sequence {\n  ParticipantFontSize 25\n  StereotypeFontSize 18\n}');
  assert.ok(sequence.ok, JSON.stringify(sequence.diagnostics));
  assert.deepEqual(sequence.input.styleRules.map(({ selector, style }) => [selector.target, selector.diagram, style.text.size]),
    [['participant', 'sequence', 25], ['participant-stereotype', 'sequence', 25], ['participant-stereotype', 'sequence', 18]]);
  const sized = compile('skinparam {\n  participant {\n    FontSize 2.4\n  }\n}');
  assert.ok(sized.ok);
  assert.equal(sized.input.styleRules[0].style.text.size, 24);
  assert.equal(sized.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(sized.sourceMap['styleRules.0.style.text.size'], { line: 3, column: 14 });
  const inactive = compile('skinparam SequenceParticipantFontSize 26');
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules, undefined);
  assert.equal(inactive.diagnostics[0].code, 'text-style-noop');
});

test('font overflow is rejected only while a matching caption consumes that size', () => {
  const selected = compile('skinparam ParticipantFontSize 2147483648');
  assert.equal(selected.ok, false);
  assert.ok(selected.diagnostics.some(row => row.code === 'text-syntax' && row.location?.line === 1));
  for (const source of [
    'skinparam ParticipantFontSize<<Unmatched>> 2147483648',
    'skinparam ParticipantFontSize 2147483648\nskinparam ParticipantFontSize 23',
  ]) {
    const ignored = compile(source);
    assert.ok(ignored.ok, JSON.stringify(ignored.diagnostics));
    assert.ok(ignored.diagnostics.some(row => row.code === 'text-style-noop' && row.location?.line === 1));
  }
});

for (const renderer of rendererNames) {
  test(renderer + ' reads caption and stereotype typography in both participant headers', async () => {
    const { svg } = await render(example, { renderer });
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const all = Array.from(root.getElementsByTagName('text'));
    for (const [text, color] of [['Inventory desk', '#28546d'], ['«certified»', '#8e3a60']]) {
      const captions = all.filter(node => node.textContent === text);
      assert.equal(captions.length, 2);
      assert.ok(captions.every(node => node.getAttribute('font-family') === 'Inkstick Mono' &&
        node.getAttribute('font-size') === '23' && node.getAttribute('fill') === color));
    }
  });
}
