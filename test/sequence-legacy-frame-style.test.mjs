import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-legacy-frame-style.ink', import.meta.url), 'utf8');
const interaction = 'group Check [Receipt]\nDesk -> Locker: Verify\nend\nref over Desk, Locker: Sign';

function backgrounds(diagram, role) {
  return diagram.styleRules.filter(({ selector }) => selector.target === role)
    .map(({ style }) => style.background).filter(Boolean);
}

test('legacy sequence blocks paint Group and Reference bodies and tabs independently', async () => {
  const model = parseText(example);
  assert.deepEqual(backgrounds(model, 'frame'), ['floralwhite']);
  assert.deepEqual(backgrounds(model, 'frame-tab'), ['skyblue']);
  assert.deepEqual(backgrounds(model, 'reference'), ['honeydew']);
  assert.deepEqual(backgrounds(model, 'reference-tab'), ['lavender']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(model, { renderer });
    assert.equal(layout.references[0].style.color, '#006400');
    assert.equal(layout.references[0].headerStyle.background, 'lavender');
  }
});

test('legacy Group tab rules follow source order and retain a stereotype qualifier', () => {
  const leading = 'skinparam SequenceGroupBackgroundColor Ivory\n';
  const css = '<style>\nsequenceDiagram { groupHeader { BackgroundColor LightBlue } }\n</style>\n';
  assert.deepEqual(backgrounds(parseText(leading + css + interaction), 'frame-tab'), ['ivory', 'lightblue']);
  assert.deepEqual(backgrounds(parseText(css + leading + interaction), 'frame-tab'), ['lightblue', 'ivory']);
  const scoped = parseText('skinparam SequenceGroupBorderColor<<receipt>> Navy\n' + interaction);
  assert.deepEqual(scoped.styleRules.map(({ selector }) => selector.stereotype), ['receipt', 'receipt']);
});

test('an inactive legacy alias does not parse its invalid paint', () => {
  const inactive = compileText('skinparam SequenceReferenceBorderThickness NoSuchValue\n' + interaction);
  assert.equal(inactive.ok, true);
  assert.deepEqual(inactive.diagnostics.map(row => [row.code, row.location.line, row.location.column]),
    [['text-style-noop', 1, 1]]);
  const active = compileText('skinparam SequenceReferenceBorderColor NoSuchValue\n' + interaction);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.map(row => [row.code, row.location.line, row.location.column]),
    [['text-syntax', 1, 1]]);
});
