import assert from 'node:assert/strict';
import test from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { extractDiagramMetadata, inlineImage, render, rendererNames, svgToExcalidraw, svgToLatex, svgToPdf, svgToPng } from '@inkstick/core';
import { readPngChunks } from '../dist/png-chunks.js';

const green = '<svg viewBox="0 0 20 16"><path fill="#14824e" d="M0 0h20v16H0z"/></svg>';
const graph = (id, label, children) => ({
  type: 'class', textFormat: 'creole', nodes: [{ kind: 'class', id, label }], ...(children && { subdiagrams: children }),
});
const asset = { ...graph('Receipt', '物流 <img:status.svg> <math>x</math> <:smile:>'),
  images: { 'status.svg': inlineImage(green) } };
const nested = graph('Manifest', 'Manifest\n<diagram:receipt>', { receipt: { diagram: asset } });
const model = graph('Dispatch', 'Dispatch\n<diagram:manifest>', { manifest: { diagram: nested, scale: 0.8 } });

function greenPixels(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const frame = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<image width="${width}" height="${height}" href="data:image/png;base64,${png.toString('base64')}"/></svg>`;
  const { pixels } = new Resvg(frame).render();
  let count = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const [r, g, b, a] = pixels.subarray(index, index + 4);
    if (Math.abs(r - 20) < 15 && Math.abs(g - 130) < 15 && Math.abs(b - 78) < 15 && a === 255) count++;
  }
  return count;
}

for (const renderer of rendererNames) {
  test(`${renderer} static exports retain nested child artwork and passive attribution`, async () => {
    const drawing = await render(model, { renderer, metadata: true });
    const png = svgToPng(drawing.svg);
    const larger = svgToPng(drawing.svg, { scale: 2 });
    const pictured = greenPixels(png);
    assert.ok(pictured > 120);
    assert.ok(greenPixels(larger) > 3 * pictured);
    assert.deepEqual(extractDiagramMetadata(png).model, extractDiagramMetadata(drawing.svg).model);
    const keys = [...readPngChunks(png)].filter(row => row.type === 'iTXt').map(row => row.data.subarray(0, row.data.indexOf(0)).toString());
    for (const keyword of ['CJK font notice', 'Math font notice', 'Copyright']) assert.ok(keys.includes(keyword));

    const pdf = await svgToPdf(drawing.svg);
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);
    const latex = svgToLatex(drawing.svg);
    assert.ok(latex.assets.some(row => greenPixels(row.data) > 120));
    const native = svgToExcalidraw(drawing.svg);
    const files = Object.values(native.scene.files);
    assert.ok(files.some(row => greenPixels(Buffer.from(row.dataURL.split(',')[1], 'base64')) > 120));
  });
}
