import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  compileText, diagram, parseDocumentSet, parseText, render, renderPng, resolveExportSize, validate, validateModel,
} from '@inkstick/core';

const source = await readFile(new URL('../examples/export-sizing.ink', import.meta.url), 'utf8');
const sized = size => diagram('class', { exportOptions: size }).class('Parcel').class('Ticket').associate('Parcel', 'Ticket');
const drawing = sized(undefined).build();

test('fit, zoom and DPI map logical axes uniformly to safe integer pixels', () => {
  const size = resolveExportSize({ scale: { width: 200, height: 80, maxFactor: 1 }, dpi: 144 }, 170.25, 90);
  assert.equal(size.logicalWidth, 171);
  assert.equal(size.logicalHeight, 90);
  assert.equal(size.factor, 4 / 3);
  assert.deepEqual([size.width, size.height], [228, 120]);
  assert.equal(size.width / size.viewBox.width, size.height / size.viewBox.height);
  assert.equal(resolveExportSize({ scale: { width: 900, maxFactor: 1 } }, 100, 60).factor, 1);
  assert.throws(() => resolveExportSize({ scale: Number.MAX_VALUE }, 200, 200), /safe integers/);
});

test('compact fraction, fit and global DPI lower to canonical export intent with located fields', () => {
  const checked = compileText(source);
  assert.ok(checked.ok);
  assert.deepEqual(checked.input.exportOptions, { scale: { width: 380, height: 240, maxFactor: 1 }, dpi: 144 });
  assert.deepEqual(checked.sourceMap['exportOptions.dpi'], { line: 3, column: 15 });
  assert.deepEqual(checked.sourceMap['exportOptions.scale.height'], { line: 2, column: 15 });
  assert.deepEqual(parseText('scale 2/3\nA -> B: scan').exportOptions, { scale: 2 / 3 });
  assert.deepEqual(parseText('scale .75\nstart\n:Scan;\nstop').exportOptions, { scale: 0.75 });
});

test('late scale/DPI declarations replace values and malformed inputs carry diagnostics', () => {
  const reset = validate('scale 8\nscale 0 width\nskinparam dpi 99999999999\nskinparam dpi 96\nclass Parcel');
  assert.equal(reset.ok, true);
  assert.deepEqual(reset.diagram.exportOptions, { dpi: 96 });
  assert.deepEqual(reset.diagnostics.map(row => row.code), ['text-scale-clamped', 'text-scale-reset']);
  const invalid = validate('scale 1/0\nclass Parcel');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 7 });
  const density = validate('skinparam dpi 99999999999\nclass Parcel');
  assert.equal(density.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(density.diagnostics[0].location, { line: 1, column: 15 });
  assert.equal(validateModel({ ...drawing, exportOptions: { scale: { maxFactor: 2 } } }).ok, false);
});

test('member content and lifelines named scale keep their ordinary syntax', () => {
  const model = parseText('class Parcel {\n  scale 2\n  skinparam dpi 144\n}');
  assert.equal(model.exportOptions, undefined);
  assert.equal(model.nodes[0].attributes.length, 2);
  assert.equal(parseText('scale -> Ticket: scan').events[0].from, 'scale');
});

test('both renderers preserve measured geometry while SVG and PNG use the physical viewport', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const settings = { scale: 1.25, dpi: 120 };
    const base = await render(drawing, { renderer });
    const input = sized(settings);
    const image = await render(input, { renderer });
    assert.deepEqual(image.document, base.document);
    assert.deepEqual(image.layout, base.layout);
    assert.equal(image.export.factor, 1.5625);
    const dimensions = image.svg.match(/^<svg[^>]*width="(\d+)" height="(\d+)" viewBox="0 0 ([^"]+)"/);
    assert.deepEqual(dimensions.slice(1, 3).map(Number), [image.width, image.height]);
    assert.match(image.svg, /data-export-dpi="120"/);
    assert.equal(image.svg.slice(image.svg.indexOf('>')), base.svg.slice(base.svg.indexOf('>')));
    const png = await renderPng(input, { renderer });
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [image.width, image.height]);
  }
});

test('physical sizing survives structural page selection while per-page source options stay local', () => {
  const text = 'scale 2\nclass Entry\nnewpage\nclass Exit';
  const result = parseDocumentSet(text);
  assert.deepEqual(result.documents.map(row => row.diagram.exportOptions), [{ scale: 2 }, undefined]);
});
