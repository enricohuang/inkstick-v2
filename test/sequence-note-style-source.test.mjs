import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, compileText, parseModel, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-note-style-source.ink', import.meta.url), 'utf8');

test('note source keeps appearance, coverage, hidden qualifier and authored locations', () => {
  const result = compileText(source);
  assert.equal(result.ok, true);
  const model = applyStyleRules(parseModel(result.input));
  const receipt = model.events[1];
  assert.deepEqual(receipt.over, ['Desk', 'Locker']);
  assert.equal(receipt.shape, 'hexagon');
  assert.deepEqual(receipt.styleClasses, ['receipt']);
  assert.deepEqual(receipt.style, { color: '#1c626e', text: { size: 20 }, background: '#d9eeee', fill: 'solid' });
  assert.deepEqual(result.sourceMap['events.1.styleClasses.0'], { line: 14, column: 25 });
  assert.deepEqual(result.sourceMap['events.1.style.background'], { line: 14, column: 37 });
  assert.equal(model.events[2].style.background, '#fff3db');
});

test('compact note defaults and the inline override reach both SVG backends', async () => {
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /fill="#d9eeee"/);
    assert.match(svg, /fill="#fff3db"/);
    assert.match(svg, /font-size="20"[^>]*>Proof of collection<\/text>/);
    assert.doesNotMatch(svg, />receipt<\/text>/);
  }
});

test('legacy note font commands share the note role and a bad field points to its token', () => {
  const base = 'Desk -> Locker\n';
  const styled = compileText(base + 'skinparam NoteFontSize 22\nnote right #aliceblue-mistyrose : Call back');
  assert.equal(styled.ok, true);
  assert.deepEqual(styled.input.styleRules[0].style, { text: { size: 22 } });
  assert.deepEqual(styled.input.events[1].style.background, {
    kind: 'linear-gradient', from: 'aliceblue', to: 'mistyrose', direction: 'vertical',
  });
  const invalid = compileText(base + 'note over Desk <<receipt : Call back');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics[0].location, { line: 2, column: 16 });
  assert.match(invalid.diagnostics[0].hint, /before the optional link/);
});
