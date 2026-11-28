import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { renderPage, renderPng, svgToPng } from '@inkstick/core';
import { crc32 } from '../dist/checksums.js';
import { readPngChunks } from '../dist/png-chunks.js';
import { withPngDensity } from '../dist/render/png-density.js';

const source = await readFile(new URL('../examples/export-sizing.ink', import.meta.url), 'utf8');
const view = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" data-export-dpi="144"><rect width="8" height="8" fill="#345"/></svg>';
const density = bytes => {
  const payload = [...readPngChunks(bytes)].find(chunk => chunk.type === 'pHYs')?.data;
  return payload && [payload.readUInt32BE(0), payload.readUInt32BE(4), payload[8]];
};

test('CRC uses public PNG polynomial with the standard test vector', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('explicit DPI follows raster zoom and precedes IDAT without changing compressed pixels', () => {
  const bytes = svgToPng(view, { scale: 2 });
  const plain = svgToPng(view.replace(' data-export-dpi="144"', ''), { scale: 2 });
  const chunks = [...readPngChunks(bytes)];
  const index = chunks.findIndex(chunk => chunk.type === 'pHYs');
  assert.ok(index > 0 && index < chunks.findIndex(chunk => chunk.type === 'IDAT'));
  assert.deepEqual(density(bytes), [11339, 11339, 1]);
  assert.deepEqual(chunks.filter(chunk => chunk.type !== 'pHYs').map(chunk => chunk.bytes),
    [...readPngChunks(plain)].map(chunk => chunk.bytes));
  assert.equal(density(plain), undefined);
});

test('both drawing backends and selected physical tiles carry the same declared density', async () => {
  const grid = source.replace('@enduml', 'page 2x2\n@enduml');
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.deepEqual(density(await renderPng(source, { renderer })), [5669, 5669, 1]);
    const page = await renderPage(grid, 2, { renderer });
    assert.deepEqual(density(svgToPng(page.svg)), [5669, 5669, 1]);
  }
});

test('density insertion replaces the previous chunk while retaining all image bytes', () => {
  const original = svgToPng(view);
  const replaced = withPngDensity(original, 96);
  const chunks = [...readPngChunks(replaced)];
  assert.equal(chunks.filter(chunk => chunk.type === 'pHYs').length, 1);
  assert.deepEqual(density(replaced), [3780, 3780, 1]);
  assert.deepEqual(withPngDensity(replaced, 144), original);
  assert.throws(() => withPngDensity(original, Number.POSITIVE_INFINITY), /PNG DPI/);
});

test('chunk readers refuse invalid checksums, truncated endings and bytes after IEND', () => {
  const original = svgToPng(view);
  const corrupt = Buffer.from(original);
  corrupt[29] ^= 1;
  for (const [bytes, expected] of [
    [corrupt, /invalid CRC/], [original.subarray(0, -12), /missing.*IEND/],
    [Buffer.concat([original, Buffer.from([0])]), /trailing or truncated/],
  ]) {
    assert.throws(() => [...readPngChunks(bytes)], expected);
  }
});
