import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { FrameStyleSchema, SpotStyleSchema, render, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/canonical-document-frame-shapes.json', import.meta.url), 'utf8'));
const block = (drawing, role) => drawing.document.blocks.find(row => row.role === role);

test('painted document frame corners reserve the measured caption clearance', async () => {
  const square = structuredClone(sample);
  delete square.titleFrameStyle.cornerCut;
  delete square.caption.frameStyle.cornerRadius;
  for (const renderer of rendererNames) {
    const [ordinary, shaped] = await Promise.all([square, sample].map(model => render(model, { renderer })));
    assert.equal(block(shaped, 'title').width - block(ordinary, 'title').width, 16);
    assert.equal(block(shaped, 'title').height - block(ordinary, 'title').height, 16);
    assert.equal(block(shaped, 'caption').width - block(ordinary, 'caption').width, 12);
    assert.equal(block(shaped, 'caption').height - block(ordinary, 'caption').height, 12);

    const xml = new DOMParser().parseFromString(shaped.svg, 'image/svg+xml');
    for (const [role, corners] of [['title', / H .* L /], ['caption', / Q /]]) {
      const frame = Array.from(xml.getElementsByTagName('g')).find(row => row.getAttribute('data-document-block') === role);
      const shadow = Array.from(frame.getElementsByTagName('g')).find(row => row.getAttribute('data-shadow') === 'true');
      assert.equal(shadow.getAttribute('data-shadow-distance'), '5');
      assert.match(shadow.getElementsByTagName('path')[0].getAttribute('d'), corners);
    }
  }
});

test('portable frame and Spot schemas preserve finite nonnegative geometry fields', () => {
  const fields = { cornerRadius: 3, cornerCut: 6, minimumWidth: 120, shadow: 4 };
  assert.deepEqual(FrameStyleSchema.parse(fields), fields);
  assert.deepEqual(SpotStyleSchema.parse({ ...fields, radius: 12 }), { ...fields, radius: 12 });
  for (const key of Object.keys(fields)) {
    assert.equal(FrameStyleSchema.safeParse({ [key]: -1 }).success, false);
  }
});
