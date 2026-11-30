import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-participant-css-fonts.ink', import.meta.url), 'utf8');

test('participant CSS emits separate inherited caption rules with physical value origins', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const { styleRules } = result.input;
  assert.ok(styleRules.every(({ selector }) => selector.kind === 'participant' && selector.diagram === 'sequence'));
  assert.deepEqual(styleRules.slice(0, 2).map(({ selector, style }) => [selector.target, style.text.font]),
    [['participant', 'mono'], ['participant-stereotype', 'mono']]);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.font'], { line: 6, column: 14 });
  const priority = styleRules.filter(({ selector }) => selector.stereotype === 'priority');
  assert.equal(priority.length, 2);
  assert.ok(priority.every(({ selector }) =>
    selector.stereotypePriority === 'first' && selector.stereotypeCase === 'insensitive'));
});

test('a stereotype descendant is accepted with a located no-effect diagnostic', () => {
  const result = compileText('<style>\nparticipant {\n  stereotype {\n    FontSize 28\n  }\n}\n</style>\nparticipant Desk\nDesk -> Board');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.styleRules, undefined);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(result.diagnostics[0].location, { line: 4, column: 1 });
});

for (const renderer of rendererNames) {
  test(renderer + ' renders priority font paint and the unqualified fallback on both participant boxes', async () => {
    const { svg } = await render(source, { renderer });
    const texts = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
    for (const [caption, color] of [['Loading desk', '#8e3a60'], ['Review board', '#28546d']]) {
      const matches = texts.filter(element => element.textContent === caption);
      assert.equal(matches.length, 2, caption);
      for (const element of matches) {
        assert.equal(element.getAttribute('fill'), color);
        assert.equal(element.getAttribute('font-family'), 'Inkstick Mono');
        assert.equal(element.getAttribute('font-size'), '22');
      }
    }
  });
}
