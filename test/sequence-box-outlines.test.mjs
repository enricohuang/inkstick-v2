import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { render, renderPages } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-box-outlines.json', import.meta.url), 'utf8'));
const silhouettes = svg => Array.from(svg.matchAll(/<g data-shadow="true" data-shadow-distance="([^"]+)"[^>]*><path d="([^"]+)" fill="([^"]+)"/g));

test('rounded and cut participant boxes reuse an outline-only shadow in both renderers', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(sample, { renderer });
    const [outer, inner] = silhouettes(result.svg);
    assert.equal(outer[1], '11');
    assert.match(outer[2], / Q /);
    assert.equal(inner[1], '6');
    assert.match(inner[2], / L /);
    assert.deepEqual([outer[3], inner[3]], ['none', 'none']);
    assert.ok(result.svg.indexOf('data-participant-box="Desk,Locker"') < result.svg.indexOf('data-lifeline="Desk"'));
  }
});

test('passive shadows leave the message ends and axes in place, and zero-width outlines omit them', async () => {
  const boxes = sample.boxes.map(box => ({ ...box, style: { ...box.style, width: 0 } }));
  const original = await render(sample);
  const suppressed = await render({ ...sample, boxes });
  assert.equal(silhouettes(suppressed.svg).length, 0);
  assert.deepEqual(suppressed.layout.lifelines, original.layout.lifelines);
  assert.deepEqual(suppressed.layout.rows, original.layout.rows);
});

test('padded export bounds contain each selected page shadow and retain the authored distance', async () => {
  const [outer, ...inner] = sample.boxes;
  const model = { ...sample, boxes: [{ ...outer, style: { ...outer.style, shadow: 1000 } }, ...inner] };
  const pages = await renderPages(model);
  assert.equal(pages.length, 2);
  for (const page of pages) {
    const owner = page.layout.boxes[0];
    const distance = Math.min(owner.width, owner.height) / 2;
    assert.equal(Number(silhouettes(page.svg)[0][1]), distance);
    assert.ok(page.document.body.width >= owner.x + owner.width + distance);
    assert.ok(page.document.body.height >= owner.y + owner.height + distance);
    assert.equal(owner.style.shadow, 1000);
  }
});
