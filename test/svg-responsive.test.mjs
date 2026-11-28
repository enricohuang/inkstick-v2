import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  SvgExportOptionsSchema, diagram, extractDiagramMetadata, parseText, render, renderImageMap,
  rendererNames, renderPages, renderPng, svgEpsViewport, svgLatexViewport, svgPdfViewport, svgToPng, svgVdxViewport,
} from '../dist/index.js';
import { materializeSvgDimensions, svgPhysicalViewport } from '../dist/render/svg-viewport.js';

const read = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const model = options => diagram('class', options).class('Station').class('Carton').associate('Station','Carton').build();
const responsive = input => ({ ...input, exportOptions:{ ...input.exportOptions,
  svg:{ ...input.exportOptions?.svg, dimensionStyle:false } } });
const size = image => ({ width:image.width,height:image.height });
const pngSize = bytes => ({ width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20) });
const renderer = 'inkstick';

test('recognizes a Boolean dimension style while preserving fixed dimensions as the default', async () => {
  assert.equal(SvgExportOptionsSchema.safeParse({dimensionStyle:false}).success, true);
  assert.equal(SvgExportOptionsSchema.safeParse({dimensionStyle:'false'}).success, false);
  const one = await render(model());
  const explicit = await render(model({exportOptions:{svg:{dimensionStyle:true}}}));
  assert.equal(explicit.svg, one.svg);
  assert.equal(read(one.svg).getAttribute('width'), String(one.width));
});

test('keeps the measured viewBox and omits intrinsic sizing on the responsive SVG root', async () => {
  const image = await render(responsive(model()));
  const root = read(image.svg);
  for (const attribute of ['width','height','style']) assert.equal(root.hasAttribute(attribute), false);
  assert.equal(root.getAttribute('viewBox'), `0 0 ${image.width} ${image.height}`);
  assert.equal(root.getAttribute('data-svg-dimensions'), 'responsive');
  assert.deepEqual(svgPhysicalViewport(image.svg), size(image));
  assert.equal(image.export, undefined);
});

test('preserves layout and pixel bytes at default size in both backends', async () => {
  const input = model({seed:31,title:'Dispatch'});
  for (const renderer of rendererNames) {
    const fixed = await render(input,{renderer}), fluid = await render(responsive(input),{renderer});
    assert.deepEqual(fluid.layout, fixed.layout);
    assert.deepEqual(fluid.document, fixed.document);
    assert.deepEqual(size(fluid), size(fixed));
    assert.deepEqual(svgToPng(fluid.svg), svgToPng(fixed.svg));
  }
});

test('honors fitted width and model density before setting responsive attributes', async () => {
  const input = model({exportOptions:{scale:{width:160},dpi:144}});
  const fixed = await render(input), fluid = await render(responsive(input));
  const root = read(fluid.svg);
  assert.equal(root.getAttribute('data-export-dpi'), '144');
  assert.equal(root.getAttribute('viewBox'),read(fixed.svg).getAttribute('viewBox'));
  assert.deepEqual(fluid.export,fixed.export);
  assert.deepEqual(svgPhysicalViewport(fluid.svg),size(fixed));
  assert.deepEqual(svgToPng(fluid.svg,{scale:1.5}),svgToPng(fixed.svg,{scale:1.5}));
});

test('materializes only a private fixed viewport for raster consumers', async () => {
  const image = await render(responsive(model()));
  const fixed = read(materializeSvgDimensions(image.svg));
  assert.equal(fixed.getAttribute('width'),String(image.width));
  assert.equal(fixed.getAttribute('height'),String(image.height));
  assert.equal(read(image.svg).hasAttribute('width'),false);
  assert.deepEqual(pngSize(await renderPng(responsive(model()))),size(image));
});

test('marks each physical tile responsive and fixes the nested SVG viewport', async () => {
  const input = responsive(model({exportOptions:{pages:{columns:2,rows:2,margin:4},dpi:144}}));
  const image = await render(input), pages = await renderPages(input);
  assert.equal(pages.length,4);
  for (const page of pages) {
    const root = read(page.svg), inner = root.getElementsByTagName('svg')[0];
    assert.equal(root.hasAttribute('width'),false);
    assert.equal(root.getAttribute('data-svg-dimensions'),'responsive');
    assert.deepEqual(svgPhysicalViewport(page.svg),size(page));
    assert.deepEqual(pngSize(svgToPng(page.svg)),size(page));
    assert.equal(inner.getAttribute('width'),String(image.width));
    assert.equal(inner.getAttribute('height'),String(image.height));
  }
});

test('retains physical tile pixel bytes with either backend', async () => {
  const input = model({exportOptions:{pages:{columns:2,rows:1,margin:4,borderColor:'navy'},scale:1.25}});
  for (const renderer of rendererNames) {
    const fixed = await renderPages(input,{renderer}), fluid = await renderPages(responsive(input),{renderer});
    assert.deepEqual(fluid.map(page=>svgToPng(page.svg)),fixed.map(page=>svgToPng(page.svg)));
  }
});

test('uses per-page sizing for logical Sequence views and keeps alternative text', async () => {
  const source = parseText('A -> B : Request\nnewpage Reply\nB --> A : Ready');
  const input = { ...source, exportOptions:{dpi:144,svg:{title:'Conversation',description:'An exchange'}} };
  const fixed = await renderPages(input), fluid = await renderPages(responsive(input));
  assert.equal(fluid.length,2);
  for (const [index, page] of fluid.entries()) {
    const root=read(page.svg);
    assert.equal(root.hasAttribute('width'),false);
    assert.equal(root.getElementsByTagName('title')[0].textContent,'Conversation');
    assert.equal(root.getElementsByTagName('desc')[0].textContent,'An exchange');
    assert.deepEqual(size(page),size(fixed[index]));
    assert.deepEqual(svgToPng(page.svg),svgToPng(fixed[index].svg));
  }
});

test('preserves the responsive outer size for compound logical and physical pages', async () => {
  const input = responsive({...parseText('A -> B : Request\nnewpage Reply\nB --> A : Ready'),
    exportOptions:{pages:{columns:2,rows:1}}});
  const pages = await renderPages(input);
  assert.equal(pages.length,4);
  assert.ok(pages.every(page=>read(page.svg).getAttribute('data-export-width')===String(page.width)));
  assert.ok(pages.every(page=>Boolean(page.page.logical)));
});

test('preserves the public print-viewport measurements', async () => {
  const modelWithSize = model({exportOptions:{scale:1.5,dpi:144}});
  const fixed = await render(modelWithSize), fluid = await render(responsive(modelWithSize));
  for (const measure of [svgPdfViewport,svgEpsViewport,svgVdxViewport,svgLatexViewport]) {
    assert.deepEqual(measure(fluid.svg),measure(fixed.svg));
  }
});

test('preserves measured image-map areas and pixel export dimensions', async () => {
  const input = diagram('class',{textFormat:'creole',exportOptions:{dpi:144}})
    .class('Desk','[[https://example.com/desks Desk]]').build();
  const fixed = await renderImageMap(input,{renderer}), fluid = await renderImageMap(responsive(input),{renderer});
  assert.ok(fixed.areas.length);
  assert.deepEqual(fluid.areas,fixed.areas);
  assert.deepEqual(size(fluid),size(fixed));
});

test('bounds responsive pixel hints using only the outer viewport', () => {
  assert.deepEqual(svgPhysicalViewport('<svg viewBox="0 0 16 24"><svg width="1" height="1"/></svg>'),{width:16,height:24});
  assert.throws(()=>svgToPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 24" data-export-width="100000" data-export-height="100000"/>'), /64 million/);
});

test('retains canonical sizing intent in the SVG and PNG metadata', async () => {
  const rendered = await render(responsive(model()),{metadata:true});
  assert.deepEqual(extractDiagramMetadata(rendered.svg).model.exportOptions.svg,{dimensionStyle:false});
  assert.deepEqual(extractDiagramMetadata(svgToPng(rendered.svg)).model.exportOptions.svg,{dimensionStyle:false});
});

test('runs the authored responsive SVG example with physical scale and density', async () => {
  const text = await readFile(new URL('../examples/svg-responsive.json',import.meta.url),'utf8');
  const image = await render(JSON.parse(text));
  assert.equal(read(image.svg).hasAttribute('width'),false);
  assert.equal(read(image.svg).getAttribute('data-export-dpi'),'144');
  assert.deepEqual(size(image),pngSize(svgToPng(image.svg)));
});
