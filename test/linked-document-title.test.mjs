import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/linked-document-title.ink', import.meta.url), 'utf8');
const dimensions = ({ x, y, width, height }) => ({ x, y, width, height });

for (const renderer of rendererNames) {
  test(`${renderer} measures a linked title consistently before and after a paint rule`, async () => {
    const model = parseText(source);
    const ordinary = await render(model, { renderer });
    const styled = await render({
      ...model, styleRules: [{ selector: { target: 'title' }, style: { text: { hyperlinkUnderline: 2 } } }],
    }, { renderer });
    const title = image => image.document.blocks.find(block => block.role === 'title');
    assert.deepEqual(dimensions(title(ordinary)), dimensions(title(styled)));
    assert.deepEqual(dimensions(ordinary.document.body), dimensions(styled.document.body));
    assert.deepEqual([ordinary.width, ordinary.height], [styled.width, styled.height]);
    assert.match(ordinary.svg, /href="https:\/\/example\.org\/dispatch"/);
    assert.match(ordinary.svg, />Open the dispatch checklist<\/text>/);
  });
}

test('plain canonical titles keep link-shaped text literal', async () => {
  const model = parseText(source);
  const image = await render({ ...model, textFormat: 'plain' });
  assert.doesNotMatch(image.svg, /href="https:\/\/example\.org\/dispatch"/);
  assert.match(image.svg, /\[\[https:\/\/example\.org\/dispatch/);
});
