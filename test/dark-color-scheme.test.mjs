import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/dark-color-scheme.json', import.meta.url), 'utf8'));

test('the canonical color-scheme field is optional and validates both values', () => {
  const { colorScheme, ...diagram } = example;
  assert.equal(parseModel(diagram).colorScheme, undefined);
  for (const scheme of ['light', 'dark']) assert.equal(parseModel({ ...diagram, colorScheme: scheme }).colorScheme, scheme);
  assert.equal(validateModel({ ...diagram, colorScheme: 'automatic' }).ok, false);
});

for (const renderer of rendererNames) {
  const options = { renderer, metadata: false };

  test(`${renderer} selects a neutral dark palette without changing measured edges`, async () => {
    const { svg, layout } = await render(example, options);
    assert.match(svg, /<rect[^>]+width="100%"[^>]+fill="#1b1b1b"/);
    assert.match(svg, /fill="#313139"/);
    assert.match(svg, /fill="#e7e7e7"/);
    assert.match(svg, /fill="#f1e6dc"/);
    assert.match(svg, /fill="#341abc"/);
    assert.match(svg, /stroke="#4e322a"/);
    const lighter = await render({ ...example, colorScheme: 'light' }, options);
    assert.deepEqual(layout.edges.map(({ points }) => points), lighter.layout.edges.map(({ points }) => points));
    assert.match(lighter.svg, /<rect[^>]+width="100%"[^>]+fill="#ffffff"/);
  });

  test(`${renderer} preserves dark theme inks and accepts an authored page surface`, async () => {
    const chalk = { ...example, theme: 'chalk', pageStyle: { background: '#334466' } };
    const image = await render(chalk, options);
    assert.match(image.svg, /<rect[^>]+width="100%"[^>]+fill="#334466"/);
    assert.match(image.svg, /fill="#f4f4e9"/);
    assert.match(image.svg, /fill="#341abc"/);
    const lighter = await render({ ...chalk, colorScheme: 'light' }, options);
    assert.equal(lighter.svg, image.svg);
  });
}
