import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, iteratePages, pageExportCount, planExportPages, render, renderExportPage, renderPage,
  renderPageFromResult, renderPages, svgToPng, validateModel,
} from '@inkstick/core';
import { dispatchGrid } from '../examples/page-grid.mjs';

const root = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const mock = (width, height) => ({
  width, height, renderer: 'inkstick',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#efefef"/></svg>`,
});

test('a physical grid rounds cells consistently and reserves a declared border frame', () => {
  const grid = planExportPages(11, 13, { columns: 3, rows: 2, borderColor: '#468', externalColor: 'lightgray' });
  assert.deepEqual(grid, {
    columns: 3, rows: 2, count: 6, cellWidth: 4, cellHeight: 7, margin: 1,
    width: 6, height: 9, sourceWidth: 11, sourceHeight: 13,
    externalColor: '#d3d3d3', borderColor: '#446688',
  });
  assert.equal(planExportPages(11, 13, { columns: 1, rows: 1, margin: 800 }).margin, 0);
});

test('export order is column-major and the final tile clips the source tail', () => {
  const image = mock(11, 13);
  const grid = planExportPages(image.width, image.height, { columns: 3, rows: 2, margin: 3 });
  const locations = Array.from({ length: grid.count }, (_, index) => {
    const { page } = renderExportPage(image, grid, index + 1);
    return [page.column, page.row, page.x, page.y];
  });
  assert.deepEqual(locations, [[0, 0, 0, 0], [0, 1, 0, 7], [1, 0, 4, 0], [1, 1, 4, 7], [2, 0, 8, 0], [2, 1, 8, 7]]);
  const last = root(renderExportPage(image, grid, 6).svg);
  const clip = last.getElementsByTagName('clipPath')[0].firstChild;
  assert.deepEqual(['width','height'].map(name => Number(clip.getAttribute(name))), [3, 6]);
  const nested = last.getElementsByTagName('svg')[0];
  assert.deepEqual(['x','y'].map(name => Number(nested.getAttribute(name))), [-5, -4]);
  assert.equal(nested.getAttribute('viewBox'), '0 0 11 13');
});

test('a single-page SDK export preserves whole-scene SVG bytes', async () => {
  const source = diagram('class').class('Receipt');
  const image = await render(source);
  assert.equal(pageExportCount(image), 1);
  assert.equal(renderPageFromResult(image, 1).svg, image.svg);
  await assert.rejects(renderPage(source, 0), /Page must be a whole number/);
  await assert.rejects(renderPage(source, 2), /through 1/);
});

test('both renderers retain the whole measured layout and seeded paint in every tile', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const options = { renderer };
    const image = await render(dispatchGrid(), options);
    const pages = await renderPages(dispatchGrid(), options);
    assert.equal(pages.length, 4);
    assert.deepEqual(pages.map(tile => tile.page.number), [1, 2, 3, 4]);
    assert.equal(image.pagination.sourceWidth, image.width);
    for (const tile of pages) {
      assert.deepEqual(tile.layout, image.layout);
      assert.deepEqual(tile.document, image.document);
      assert.deepEqual(tile.sourceExport, image.export);
      assert.match(tile.svg, /data-export-dpi="120"/);
      const scene = root(tile.svg).getElementsByTagName('svg')[0];
      assert.equal(scene.getAttribute('width'), String(image.width));
      const png = svgToPng(tile.svg);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [tile.width, tile.height]);
    }
    assert.equal((await renderPage(dispatchGrid(), 3, options)).svg, pages[2].svg);
  }
});

test('large grids can stream or select a tile while full collection is bounded', async () => {
  const input = diagram('class', { exportOptions: { pages: { columns: 2000, rows: 2000 } } }).class('Receipt');
  await assert.rejects(renderPages(input), /4000000 pages, above maxPages/);
  await assert.rejects(renderPages(input, { maxPages: 0 }), /positive safe integer/);
  const selected = await renderPage(input, 4_000_000);
  assert.deepEqual([selected.page.column, selected.page.row], [1999, 1999]);
  const stream = iteratePages(input);
  assert.equal((await stream.next()).value.page.number, 1);
  await stream.return();
});

test('grid declarations reject invalid physical bounds and nonliteral colors', () => {
  assert.throws(() => planExportPages(200, 100, { columns: 2_147_483_647, rows: 2_147_483_647 }), /page count/);
  assert.throws(() => planExportPages(0, 100), /source viewport/);
  const details = { type: 'class', nodes: [{ id: 'A', kind: 'class' }] };
  assert.equal(validateModel({ ...details, exportOptions: { pages: { columns: 0, rows: 1 } } }).ok, false);
  assert.equal(validateModel({ ...details, exportOptions: { pages: { columns: 1, rows: 1, borderColor: 'url(#x)' } } }).ok, false);
});
