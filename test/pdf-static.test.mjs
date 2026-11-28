import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maxPdfPagePoints, render, rendererNames, svgPdfViewport, svgToPdf, svgToPng, svgsToPdf } from '@inkstick/core';

const frame = (body, attributes = 'width="160" height="120"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;
const body = '<rect width="100%" height="100%" fill="white"/><text x="20" y="42">Parcel ready</text>';
const words = binary => binary.toString('latin1');
const mediaBoxes = pdf => [...words(pdf).matchAll(/\/MediaBox \[0 0 ([0-9.]+) ([0-9.]+)\]/g)]
  .map(([, width, height]) => [Number(width), Number(height)]);

test('printed PDF point sizing applies authored density before composing the view', async () => {
  const svg = frame(body, 'width="161" height="121" data-export-dpi="192"');
  assert.deepEqual(svgPdfViewport(svg), { width: 60.375, height: 45.375, svgWidth: 161, svgHeight: 121, dpi: 192, units: 'PDF points (1/72 inch)' });
  assert.deepEqual(mediaBoxes(await svgToPdf(svg)), [[60.375, 45.375]]);
  assert.equal(maxPdfPagePoints, 14_400);
  assert.throws(() => svgPdfViewport(frame(body, 'width="50000" height="50"')), /14400/);
});

test('ordered async pages retain independent viewport dimensions', async () => {
  const first = frame(body), second = frame(body, 'width="120" height="60" data-export-dpi="72"');
  async function* pages() { yield first; yield second; }
  const bytes = await svgsToPdf(pages());
  assert.deepEqual(mediaBoxes(bytes), [[120, 90], [120, 60]]);
  assert.deepEqual(bytes, await svgsToPdf([first, second]));
  assert.match(words(bytes), /\/Count 2/);
});

test('both rendering styles use bundled selectable text and stable PDF bytes', async () => {
  for (const renderer of rendererNames) {
    const page = await render('title Parcel route\nClerk -> Desk: Bring parcel', { renderer });
    const result = await svgToPdf(page.svg);
    assert.deepEqual(result, await svgToPdf(page.svg));
    assert.equal(words(result).slice(0, 8), '%PDF-1.7');
    assert.match(words(result), /\/FontFile2/);
    assert.match(words(result), renderer === 'inkstick' ? /Kalam-Regular/ : /InkstickExcalifont-Regular/);
    assert.doesNotMatch(words(result), /\/Subtype \/Image/);
  }
});

test('passive source and font attachments use stable names and deduplicate identical records', async () => {
  const { svg } = await render('Clerk -> Desk: Verify pickup', { metadata: true });
  const output = words(await svgsToPdf([svg, svg]));
  assert.match(output, /inkstick-font-licenses\.txt/);
  assert.match(output, /inkstick-source-1\.json/);
  assert.doesNotMatch(output, /inkstick-source-2\.json|\/JavaScript/);
  const without = words(await svgToPdf(frame(body)));
  assert.match(without, /inkstick-font-licenses\.txt/);
  assert.doesNotMatch(without, /inkstick-source-/);
});

test('PDF viewport annotations clamp passive links and never execute a script', async () => {
  const svg = frame('<title>Parcel pickup</title><script>hidden script</script><a href="https://example.org/parcel">' +
    '<rect x="-12" y="-8" width="200" height="200" fill="blue"/></a>');
  const pdf = words(await svgToPdf(svg));
  assert.match(pdf, /\/Subtype \/Link/);
  assert.match(pdf, /\/Rect \[0 0 120 90\]/);
  assert.match(pdf, /https:\/\/example\.org\/parcel/);
  assert.match(pdf, /Parcel pickup/);
  assert.doesNotMatch(pdf, /hidden script|\/JavaScript/);
});

test('a captured local PNG remains an image within the PDF vector viewport', async () => {
  const bitmap = svgToPng(frame('<rect width="10" height="9" fill="red"/>', 'width="10" height="9"'));
  const image = `<image x="10" y="15" width="30" height="27" href="data:image/png;base64,${bitmap.toString('base64')}"/>`;
  assert.match(words(await svgToPdf(frame(image))), /\/Subtype \/Image/);
});

test('malformed, external and cyclic resources produce bounded PDF refusals', async () => {
  for (const [source, error] of [
    ['<!DOCTYPE svg>' + frame(body), /document types/],
    [frame('<image href="https://example.org/parcel.png" width="10" height="20"/>'), /must be embedded/],
    [frame('<a href="javascript:void(0)"><rect width="10" height="10"/></a>'), /passive URLs/],
    [frame('<defs><g id="loop"><use href="#loop"/></g></defs><use href="#loop"/>'), /cyclic resource/],
    [frame('<rect width="1" height="2" clip-path="url(#missing)"/>'), /reference.*not found/],
  ]) await assert.rejects(svgToPdf(source), error);
});

test('empty input, page count and sub-point matrices report their explicit limits', async () => {
  await assert.rejects(svgsToPdf([]), /at least one/);
  await assert.rejects(svgsToPdf([frame(body), frame(body)], { maxPages: 1 }), /maxPages 1/);
  await assert.rejects(svgsToPdf([frame(body)], { maxPages: -1 }), /positive safe integer/);
  await assert.rejects(svgToPdf(frame(body, 'width="1" height="1" viewBox="0 0 100000000 100000000"')), /coordinate precision/);
});
