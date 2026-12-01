import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, parseText, pngPresentations, render, renderPage, renderPng, svgToPng } from '@inkstick/core';

const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const groups = svg => Array.from(xml(svg).getElementsByTagName('g'));

test('Braille uses fixed uncased caption masks and preserves authored eight-dot cells', async () => {
  assert.deepEqual(pngPresentations, ['standard', 'braille']);
  const model = { type: 'class', nodes: [{ id: 'Sample', kind: 'class', label: 'Az 012 Ω🦉 ⣀⣿' }], edges: [] };
  const inkstick = await render(model, { pngPresentation: 'braille' });
  const excalidraw = await render({ ...model, seed: 48, colorMode: 'monochrome' }, {
    pngPresentation: 'braille', renderer: 'excalidraw',
  });
  assert.equal(excalidraw.renderer, 'inkstick');
  assert.equal(excalidraw.svg, inkstick.svg);
  assert.equal(xml(inkstick.svg).documentElement.getAttribute('data-png-presentation'), 'braille');
  const cells = groups(inkstick.svg).filter(node => node.hasAttribute('data-braille-cell'));
  assert.deepEqual(cells.map(node => Number(node.getAttribute('data-braille-cell'))), [1, 53, 26, 1, 3, 63, 63, 63, 192, 255]);
  const eightDot = cells.at(-1);
  const column = Number(eightDot.getAttribute('data-column')) * 10;
  const row = Number(eightDot.getAttribute('data-row')) * 16;
  const dots = Array.from(eightDot.getElementsByTagName('circle'), node =>
    [Number(node.getAttribute('cx')) - column, Number(node.getAttribute('cy')) - row]);
  assert.deepEqual(dots, [[2, 2], [2, 6], [2, 10], [6, 2], [6, 6], [6, 10], [2, 14], [6, 14]]);
  assert.equal((await render(model, { pngPresentation: 'standard', renderer: 'excalidraw' })).renderer, 'excalidraw');
  await assert.rejects(render(model, { pngPresentation: 'invalid' }), error =>
    error.diagnostics?.some(row => row.code === 'export-presentation' && row.path === 'pngPresentation'));
});

test('selected Sequence pages keep arrow direction and recoverable source in the PNG', async () => {
  const source = 'Clerk -> Desk: check label 2\nnewpage\nDesk --> Clerk: label ready';
  const options = { pngPresentation: 'braille', metadata: true };
  const first = await renderPage(source, 1, options);
  const second = await renderPage(source, 2, options);
  const marker = svg => groups(svg).filter(node => node.hasAttribute('data-braille-marker'));
  assert.equal(first.page.logical.number, 1);
  assert.equal(second.page.logical.number, 2);
  assert.deepEqual(marker(first.svg).map(node => node.getAttribute('data-braille-marker')), ['triangle-filled']);
  assert.deepEqual(marker(second.svg).map(node => node.getAttribute('data-braille-marker')), ['open']);
  assert.ok(Number(marker(first.svg)[0].getAttribute('data-tip-x')) > Number(marker(second.svg)[0].getAttribute('data-tip-x')));
  assert.deepEqual(extractDiagramMetadata(svgToPng(second.svg)).model, parseText(source));
  const png = await renderPng(source, { ...options, scale: 2 });
  const whole = await render(source, options);
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(png.readUInt32BE(16), whole.width * 2);
  assert.equal(png.readUInt32BE(20), whole.height * 2);
});
