import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-box-style-rules.json', import.meta.url), 'utf8'));

test('box rules supply measured captions and paint while inline fields override them', async () => {
  const model = parseModel(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const [outer, inner] = layout.boxes;
    assert.equal(outer.style.background, 'lightblue');
    assert.equal(outer.style.shadow, 6);
    assert.equal(outer.captionRows[0].appearance.size, 17);
    assert.equal(inner.style.background, 'ivory');
    assert.equal(inner.style.shadow, 0);
    assert.equal(inner.style.text.color, 'darkslategray');
    assert.equal(inner.style.text.bold, true);
    assert.equal(svg.match(/data-shadow-distance=/g)?.length, 1);
  }
});

test('box selectors stay scoped to the Sequence family and to subjects without participant identities', async () => {
  const unmatched = [
    { selector: { target: 'box', diagram: 'class' }, style: { background: 'red' } },
    { selector: { target: 'box', id: 'Desk' }, style: { background: 'red' } },
  ];
  const model = parseModel({ ...sample, styleRules: unmatched });
  const { layout } = await render(model);
  assert.equal(layout.boxes[0].style, undefined);
  assert.equal(layout.boxes[1].style.background, 'ivory');
});

test('element defaults reach the boxes without changing recoverable authoring', async () => {
  const defaults = { selector: { target: 'element' }, style: { color: 'gray', text: { font: 'mono' } } };
  const model = parseModel({ ...sample, styleRules: [defaults, ...sample.styleRules] });
  const { layout, svg } = await render(model, { metadata: true });
  assert.equal(layout.boxes[0].style.color, 'teal');
  assert.equal(layout.boxes[0].style.text.font, 'mono');
  assert.deepEqual(extractDiagramMetadata(svg).model, model);
  assert.deepEqual(layout.rows.map(({ event }) => [event.from, event.to]), [['Desk', 'Locker'], ['Locker', 'Audit']]);
});
