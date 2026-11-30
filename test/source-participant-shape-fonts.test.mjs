import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, participantKinds, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-participant-shape-fonts.ink', import.meta.url), 'utf8');

test('shape font aliases select authored Sequence participant kinds and stereotype rows', () => {
  const declarations = participantKinds.map((kind, index) => kind + ' Head' + index + ' <<Audit>>');
  const captionKinds = participantKinds.filter(kind => kind !== 'collections');
  const fontSettings = captionKinds.flatMap(kind => [
    'skinparam ' + kind + 'FontSize 23',
    'skinparam ' + kind + 'StereotypeFontColor<<audit>> #28546d',
  ]);
  const input = [...fontSettings, ...declarations, 'Head0 -> Head7 : Inspect cargo'].join('\n');
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics, []);
  for (const kind of captionKinds) {
    const rules = result.input.styleRules.filter(({ selector }) => selector.kind === kind &&
      (selector.target === 'participant' || selector.target === 'participant-stereotype'));
    assert.deepEqual(rules.map(({ selector, style }) => [selector.target, style.text]),
      [['participant', { size: 23 }], ['participant-stereotype', { size: 23 }],
        ['participant-stereotype', { color: '#28546d' }]]);
    assert.equal(rules[2].selector.stereotypeCase, 'insensitive');
  }
});

test('compact shape blocks and Sequence scopes preserve the value location', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = result.input.styleRules.findIndex(rule => rule.selector.kind === 'queue' && rule.style.text?.font === 'mono');
  assert.ok(index >= 0);
  assert.deepEqual(result.sourceMap['styleRules.' + index + '.style.text.font'], { line: 6, column: 12 });
  const actor = compileText('skinparam sequence {\n  ActorFontSize 22\n}\nactor Lead\nLead -> Log');
  assert.ok(actor.ok, JSON.stringify(actor.diagnostics));
  assert.ok(actor.input.styleRules.every(rule => rule.selector.diagram === 'sequence' && rule.selector.kind === 'actor'));
  const inactive = compileText('skinparam SequenceActorFontSize 23\nactor Lead\nLead -> Log');
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules, undefined);
  assert.equal(inactive.diagnostics[0].code, 'text-style-noop');
  const collections = compileText('skinparam CollectionsFontSize 23\ncollections Forms\nForms -> Log');
  assert.ok(collections.ok);
  assert.equal(collections.input.styleRules, undefined);
  assert.equal(collections.diagnostics[0].code, 'text-style-noop');
});

for (const renderer of rendererNames) {
  test(renderer + ' paints each shape cue on heads and footboxes', async () => {
    const { svg } = await render(source, { renderer });
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const texts = Array.from(root.getElementsByTagName('text'));
    for (const [caption, attribute, expected] of [
      ['Gate coordinator', 'fill', '#28546d'],
      ['Review queue', 'font-family', 'Inkstick Mono'],
      ['Review queue', 'font-size', '22'],
      ['«reviewed»', 'fill', '#8e3a60'],
    ]) {
      const rows = texts.filter(row => row.textContent === caption);
      assert.equal(rows.length, 2, caption);
      assert.ok(rows.every(row => row.getAttribute(attribute) === expected), caption);
    }
  });
}
