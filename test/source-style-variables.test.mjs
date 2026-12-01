import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-style-variables.ink', import.meta.url), 'utf8');

test('a style element shares one variable table and applies its paints in source order', async () => {
  const model = parseText(source);
  const light = applyStyleRules({ ...model, colorScheme: 'light' });
  const dark = applyStyleRules({ ...model, colorScheme: 'dark' });
  assert.equal(light.nodes[0].style.background, '#eaf2ff');
  assert.equal(dark.nodes[0].style.background, '#334963');
  assert.equal(dark.nodes[0].style.width, 2);
  for (const renderer of rendererNames) {
    const image = await render({ ...model, colorScheme: 'dark' }, { renderer });
    assert.match(image.svg, /#334963/i);
  }
});

test('later elements, wrong-case names and forward definitions keep their physical warnings', () => {
  const result = compileText('<style>\nroot { --Tone: #246; }\n</style>\n<style>\nclass { LineColor var(--Tone); BackgroundColor var(--tone) }\n</style>\nclass Parcel');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.location.line]), [
    ['text-style-noop', 5], ['text-style-noop', 5],
  ]);
  const node = applyStyleRules(parseText('<style>\nclass { BackgroundColor var(--fill) }\nroot { --fill: #246; }\n</style>\nclass Parcel')).nodes[0];
  assert.equal(node.style.background, '#ffffff');
});
