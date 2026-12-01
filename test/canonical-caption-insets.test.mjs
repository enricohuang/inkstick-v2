import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { extractDiagramMetadata, render, rendererNames, TextStyleSchema } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/canonical-caption-insets.json', import.meta.url), 'utf8'));
const caption = drawing => drawing.document.blocks.find(block => block.role === 'caption');

test('Classifier and document captions reserve padding once across multiple rows', async () => {
  const plain = structuredClone(sample);
  delete plain.nodes[0].headerTextStyle.padding;
  delete plain.caption.style.text.padding;
  for (const renderer of rendererNames) {
    const base = await render(plain, { renderer });
    const inset = await render(sample, { renderer, metadata: true });
    const [box] = inset.layout.nodes;
    const [original] = base.layout.nodes;
    assert.equal(box.width - original.width, 24);
    assert.equal(box.height - original.height, 12);
    assert.equal(caption(inset).width - caption(base).width, 24);
    assert.equal(caption(inset).height - caption(base).height, 12);
    assert.deepEqual(caption(inset).paddingInsets, { top: 13, right: 19, bottom: 15, left: 21 });
    assert.deepEqual(extractDiagramMetadata(inset.svg).model.nodes[0].headerTextStyle.padding,
      sample.nodes[0].headerTextStyle.padding);
  }
});

test('Sequence participant stereotypes share their heading insets unless explicitly overridden', async () => {
  const source = {
    type: 'sequence',
    participants: [{ id: 'A', label: 'Admission desk', stereotypes: ['Gatekeeper'] }, { id: 'B' }],
    events: [{ type: 'message', from: 'A', to: 'B', label: 'Check' }],
  };
  for (const renderer of rendererNames) {
    for (const stereotypePosition of [undefined, 'bottom']) {
      const model = { ...source, ...(stereotypePosition && { view: { stereotypePosition } }) };
      const base = await render(model, { renderer });
      const padded = structuredClone(model);
      padded.participants[0].style = { text: { padding: 6 } };
      const shared = await render(padded, { renderer });
      assert.equal(shared.layout.lifelines[0].headerHeight - base.layout.lifelines[0].headerHeight, 12);
      padded.participants[0].stereotypeTextStyle = { padding: 4 };
      const separate = await render(padded, { renderer });
      assert.equal(separate.layout.lifelines[0].headerHeight - base.layout.lifelines[0].headerHeight, 20);
    }
  }
});

test('caption insets use the portable box-spacing bounds', () => {
  for (const padding of [0, 1.5, { top: 0, right: 1, bottom: 2, left: 3 }]) {
    assert.deepEqual(TextStyleSchema.parse({ padding }), { padding });
  }
  for (const padding of [-1, '3', 2147483648, { top: 1 }, { top: 0, right: -1, bottom: 2, left: 3 }]) {
    assert.equal(TextStyleSchema.safeParse({ padding }).success, false);
  }
});
