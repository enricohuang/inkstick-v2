import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { Resvg } from '@resvg/resvg-js';
import { BoxSpacingSchema, InsetsSchema, PageStyleSchema, diagram, parseDiagram, render, renderPage, svgToPng, extractDiagramMetadata } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/page-margins.json', import.meta.url), 'utf8'));
const surrounding = model.pageStyle.margin;
const authored = { ...model, pageStyle: { background: model.pageStyle.background } };

function shifts(before, after, margin) {
  assert.equal(after.width, Math.ceil(before.width + margin.left + margin.right));
  assert.equal(after.height, Math.ceil(before.height + margin.top + margin.bottom));
  assert.deepEqual(after.body, { ...before.body, x: before.body.x + margin.left, y: before.body.y + margin.top });
  assert.deepEqual(after.blocks, before.blocks.map(block => ({ ...block, x: block.x + margin.left, y: block.y + margin.top })));
}

test('Page margins accept uniform distances and require every side for named insets', () => {
  assert.equal(BoxSpacingSchema.parse(12), 12);
  assert.deepEqual(InsetsSchema.parse(surrounding), surrounding);
  assert.deepEqual(PageStyleSchema.parse({ margin: surrounding }), { margin: surrounding });
  for (const bad of [-1, Infinity, 2147483648, { top: 10, left: 12 }, { ...surrounding, inside: 5 }])
    assert.equal(BoxSpacingSchema.safeParse(bad).success, false);
});

test('Asymmetric page insets translate measured content together in both styles', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const a = await render(authored, { renderer });
    const b = await render(model, { renderer, metadata: true });
    shifts(a.document, b.document, surrounding);
    assert.deepEqual(b.layout, a.layout);
    assert.deepEqual(extractDiagramMetadata(b.svg).model.pageStyle, model.pageStyle);
    const tree = new DOMParser().parseFromString(b.svg,'image/svg+xml').documentElement;
    assert.equal(Number(tree.getAttribute('width')), b.document.width);
    assert.equal(Number(tree.getAttribute('height')), b.document.height);
    const transforms = Array.from(tree.getElementsByTagName('g')).map(node => node.getAttribute('transform')).filter(Boolean);
    assert.ok(transforms.includes(`translate(${b.document.body.x} ${b.document.body.y})`));
  }
});

test('Uniform builder margins and named equal sides emit the same viewport', async () => {
  const margin = 17;
  const options = { pageStyle: { margin } };
  const builder = diagram('class', options).class('Depot');
  const fixed = await render(builder);
  const labeled = await render({ ...builder.build(), pageStyle: { margin: { top: margin, right: margin, bottom: margin, left: margin } } });
  assert.equal(fixed.svg, labeled.svg);
  const original = await render({ ...builder.build(), pageStyle: undefined });
  assert.equal(fixed.width - original.width, 34);
  assert.equal(fixed.height - original.height, 34);
});

test('Paint and logical margin resolve separately across page rules', async () => {
  const base = await render(authored);
  const styleRules = [
    { selector: { target: 'page', diagram: 'class' }, style: { background: 'blue', margin: 8 } },
    { selector: { target: 'page', cascade: 'source-order' }, style: { background: 'red', margin: 19 } },
    { selector: { target: 'page', diagram: 'sequence' }, style: { margin: 35 } },
  ];
  const scene = await render({ ...model, styleRules, pageStyle: undefined });
  shifts(base.document, scene.document, { top: 8, right: 8, bottom: 8, left: 8 });
  const override = await render({ ...model, styleRules, pageStyle: { margin: 12 } });
  shifts(base.document, override.document, { top: 12, right: 12, bottom: 12, left: 12 });
  const pixels = new Resvg(override.svg, { font: { loadSystemFonts: false } }).render().pixels;
  assert.deepEqual([...pixels.subarray(0,4)],[0,0,255,255]);
});

test('Logical page padding grows the source viewport before physical export tiling', async () => {
  const doc = { ...model, exportOptions: { dpi: 144, pages: { columns: 2, rows: 1, margin: 6 } } };
  const full = await render(doc), tile = await renderPage(doc, 2);
  assert.equal(full.width, Math.round(full.document.width * 1.5));
  assert.equal(tile.page.sourceWidth, full.width);
  assert.equal(tile.page.sourceHeight, full.height);
  assert.equal(tile.page.margin, 6);
  assert.equal(tile.width, Math.ceil(full.width / 2) + 12);
  assert.equal(svgToPng(tile.svg).readUInt32BE(16), tile.width);
});

test('Timing and logical Sequence pages retain the same authored margin and semantic order', async () => {
  const timing = JSON.parse(await readFile(new URL('../examples/timing.json', import.meta.url), 'utf8'));
  const a = await render(timing), b = await render({ ...timing, pageStyle: { margin: surrounding } });
  shifts(a.document, b.document, surrounding);
  assert.deepEqual(b.layout, a.layout);
  const source = 'Clerk -> Desk: First\nnewpage Then\nDesk --> Clerk: Second';
  const first = parseDiagram(source);
  const page = await renderPage(first, 2);
  const padded = await renderPage({ ...first, pageStyle: { margin: surrounding } }, 2);
  shifts(page.document, padded.document, surrounding);
  assert.deepEqual(page.page.logical, padded.page.logical);
});
