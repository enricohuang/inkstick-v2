import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  diagram, rendererNames, renderPages, renderSvg, svgToEps, svgToExcalidraw,
  svgToImageMap, svgToLatex, svgToPdf, svgToPng, svgToVdx,
} from '../dist/index.js';
import { readStaticSvg } from '../dist/render/svg-scene.js';

const settings = {interactive:true, hoverColor:'green'};
const graph = (svg = {}, extra = {}) => diagram('class', {
  title:'Dispatch', textFormat:'creole', exportOptions:{svg,...extra},
}).class('Desk','[[#details Desk]]').class('Courier').associate('Desk','Courier',{label:'Provides parcel'});
const sequence = (svg, extra = {}) => diagram('sequence',{exportOptions:{svg,...extra}})
  .participant('Desk').participant('Courier').message('Desk','Courier','Prepare')
  .pageBreak('Receipt').message('Courier','Desk','Received');
const pdfHeader = bytes => assert.match(bytes.subarray(0,8).toString(),/^%PDF-1\.7/);

test('projects the emitted browser rules to a passive scene while retaining bundled font styles', async () => {
  const live = await renderSvg(graph(settings));
  const root = readStaticSvg(live);
  assert.equal(root.getAttribute('data-inkstick-interactive'),'class');
  const styles = Array.from(root.getElementsByTagName('style'), row=>row.textContent);
  assert.equal(styles.length,1);
  assert.match(styles[0],/@font-face/);
  assert.match(live,/:hover/);
});

test('exports actual PDF from both interactive graph styles', async () => {
  for (const renderer of rendererNames) pdfHeader(await svgToPdf(await renderSvg(graph(settings),{renderer})));
});

test('exports outlined EPS with the same physical bounds as the idle drawing', async () => {
  const settingsEps = svgToEps(await renderSvg(graph(settings)));
  const idleEps = svgToEps(await renderSvg(graph()));
  assert.equal(settingsEps.match(/%%HiResBoundingBox:[^\n]+/)?.[0],idleEps.match(/%%HiResBoundingBox:[^\n]+/)?.[0]);
  assert.match(settingsEps,/curveto/);
  assert.doesNotMatch(settingsEps,/data-svg-dimmed|:hover/);
});

test('produces selectable EPS font subsets for the interactive scene', async () => {
  const eps = svgToEps(await renderSvg(graph(settings)),{text:'selectable'});
  assert.match(eps,/\/%?.+?\s+findfont/);
  assert.match(eps,/Inkstick-Title-UTF8-Hex: 8 bytes/);
  assert.match(eps,/4469737061746368/i);
});

test('exports the same measured VDX path and link counts in both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const active = svgToVdx(await renderSvg(graph(settings),{renderer}));
    const idle = svgToVdx(await renderSvg(graph(),{renderer}));
    assert.deepEqual([active.width,active.height,active.pathCount,active.linkCount],
      [idle.width,idle.height,idle.pathCount,idle.linkCount]);
    assert.match(active.xml,/<VisioDocument/);
  }
});

test('exports original TeX drawing paths and retains source links', async () => {
  const active = svgToLatex(await renderSvg(graph(settings)));
  const idle = svgToLatex(await renderSvg(graph()));
  assert.match(active.tex,/\\begin\{tikzpicture\}/);
  assert.ok(active.linkCount>0);
  assert.deepEqual([active.width,active.height,active.glyphCount,active.pathCount],
    [idle.width,idle.height,idle.glyphCount,idle.pathCount]);
});

test('makes the same clickable image-map areas with graph focus enabled', async () => {
  const active = svgToImageMap(await renderSvg(graph(settings)));
  const idle = svgToImageMap(await renderSvg(graph()));
  assert.ok(active.areas.length>0);
  assert.deepEqual(active.areas,idle.areas);
});

test('keeps the participant follow button out of exported logical page appearance', async () => {
  const pages = await renderPages(sequence(settings));
  assert.equal(pages.length,2);
  for (const {svg} of pages) {
    pdfHeader(await svgToPdf(svg));
    assert.ok(svgToVdx(svg).pathCount>0);
    assert.doesNotMatch(svgToLatex(svg).tex,/Follow participant headers/);
  }
});

test('reads browser styles from the original scene nested in each physical tile', async () => {
  const tiled = await renderPages(graph({...settings,dimensionStyle:false},{pages:{columns:2,rows:1},dpi:120}));
  assert.equal(tiled.length,2);
  for (const {svg} of tiled) {
    pdfHeader(await svgToPdf(svg));
    assert.match(svgToEps(svg),/%%HiResBoundingBox:/);
  }
});

test('keeps all seeded static raster pixels before browser activation', async () => {
  for (const renderer of rendererNames) {
    const active = await renderSvg(graph(settings),{renderer});
    const plain = await renderSvg(graph(),{renderer});
    assert.deepEqual(svgToPng(active),svgToPng(plain));
  }
});

test('continues to reject authored styling rules even with a recognized presentation attribute', async () => {
  const live = await renderSvg(graph(settings));
  const altered = live.replace(/<style data-inkstick-hover-style="true">/, '$&path{stroke:red}');
  await assert.rejects(svgToPdf(altered),/styles need explicit SVG attributes/);
  assert.throws(()=>svgToEps(altered),/styles need explicit SVG attributes/);
  assert.throws(()=>svgToVdx(altered),/explicit measured attributes/);
  assert.throws(()=>svgToImageMap(altered),/explicit measured attributes/);
});

test('creates the same editable native shapes from the idle interaction', async () => {
  const active = svgToExcalidraw(await renderSvg(graph(settings)));
  const idle = svgToExcalidraw(await renderSvg(graph()));
  assert.equal(active.scene.elements.length,idle.scene.elements.length);
  assert.deepEqual(Object.keys(active.scene.files),Object.keys(idle.scene.files));
});
