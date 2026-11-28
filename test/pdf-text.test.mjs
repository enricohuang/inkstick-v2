import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { render, rendererNames, svgToPdf, svgsToPdf } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" font-family="Kalam">${body}</svg>`;
const halo = '<text x="11" y="30" stroke="#444444" stroke-width="2" paint-order="stroke fill" fill="navy">Parcel ready</text>';
const pageStreams = bytes => [...bytes.toString('latin1').matchAll(/\/Length (\d+)\n\/Filter \/FlateDecode\n>>\nstream\n/g)]
  .map(match => inflateSync(bytes.subarray(match.index + match[0].length, match.index + match[0].length + Number(match[1]))).toString('latin1'))
  .filter(stream => /(?:^|\n)(?:BT|q|Q|S|n|[0-9.]+ w)(?:\n|$)/.test(stream)).join('\n');
const omitted = stream => (stream.match(/\/ActualText \(\) >> BDC/g) ?? []).length;

test('synthetic text stroke shares bundled glyph data and suppresses only the halo', async () => {
  const bytes = await svgToPdf(frame(halo));
  const source = pageStreams(bytes);
  assert.equal(omitted(source), 1);
  assert.equal((source.match(/\bEMC\b/g) ?? []).length, 1);
  assert.equal((bytes.toString('latin1').match(/\/FontFile2/g) ?? []).length, 1);
  assert.match(source, /__InkstickPdfDecoration/);
});

test('generated duplicate fill marks the earlier copy and its halo as decorative', async () => {
  const foreground = halo.replace(' stroke="#444444" stroke-width="2" paint-order="stroke fill"', '');
  const body = `<g data-rich-text="true">${halo}${foreground}</g>`;
  const source = pageStreams(await svgToPdf(frame(body)));
  assert.equal(omitted(source), 2);
  assert.equal((source.match(/\bEMC\b/g) ?? []).length, 2);
});

test('authored repetitions and outline-only text remain selectable independently', async () => {
  const repeated = halo + halo.replace('y="30"', 'y="73"');
  const outline = '<text x="15" y="95" fill="none" stroke="red" paint-order="stroke fill">Outline label</text>';
  assert.equal(omitted(pageStreams(await svgToPdf(frame(repeated)))), 2);
  assert.equal(omitted(pageStreams(await svgToPdf(frame(outline)))), 0);
});

test('local reference IDs still draw complete synthetic and selectable text', async () => {
  const body = '<defs>' + halo.replace('<text ', '<text id="label" ') + '</defs><use href="#label" x="24" y="18"/>';
  assert.equal(omitted(pageStreams(await svgToPdf(frame(body)))), 1);
  const bad = '<text x="20" y="26" style="font-family:__InkstickPdfDecoration2">Reserved</text>';
  await assert.rejects(svgToPdf(frame(bad)), /private decorative font/);
});

test('styled children retain distinct bundled faces in both text layers', async () => {
  const text = '<text x="12" y="38" font-family="Kalam" paint-order="stroke fill" stroke="navy" stroke-width="2">Desk ' +
    '<tspan font-family="Inkstick Mono">A19</tspan></text>';
  const bytes = await svgToPdf(frame(text));
  assert.match(bytes.toString('latin1'), /InkstickMono-Regular/);
  assert.match(bytes.toString('latin1'), /Kalam-Regular/);
  assert.ok(omitted(pageStreams(bytes)) > 0);
});

test('zero-length PDF dash entries preserve the authored sequence and phase', async () => {
  const a = '<path d="M5 20H130" stroke="blue" stroke-width="4" stroke-dasharray="0 4" fill="none"/>';
  const b = '<path d="M5 50H130" stroke="red" stroke-dasharray="0 3 2 5" stroke-dashoffset="2" fill="none"/>';
  const source = pageStreams(await svgToPdf(frame(a + b)));
  assert.match(source, /\[0 4\] 0 d/);
  assert.match(source, /\[0 3 2 5\] (?:-?2|8) d/);
});

test('ordinary PDF text from both rendering backends remains selectable', async () => {
  const pages = [];
  for (const renderer of rendererNames) {
    const view = await render('Clerk -> Desk: **Parcel ready**', { renderer });
    pages.push(view.svg);
  }
  const result = await svgsToPdf(pages);
  assert.match(result.toString('latin1'), /\/Count 2/);
  assert.match(result.toString('latin1'), /Kalam-Regular/);
  assert.match(result.toString('latin1'), /InkstickExcalifont-Regular/);
  assert.equal(omitted(pageStreams(result)), 0);
});
