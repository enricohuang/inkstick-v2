import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  extractDiagramMetadata, parseText, render, renderPages, rendererNames, svgToEps, svgToExcalidraw,
  svgToImageMap, svgToLatex, svgToPdf, svgToPng, svgToVdx, validate,
} from '@inkstick/core';

const cargo = JSON.parse(readFileSync(new URL('../examples/responsive-colors.json', import.meta.url)));
const responsive = (model, svg = {}) => ({
  ...model, exportOptions: { ...model.exportOptions, svg: { ...model.exportOptions?.svg, ...svg, responsiveColorScheme: true } },
});
const readSvg = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const selector = 'data-inkstick-color-scheme';
const viewLayers = root => Array.from(root.childNodes).filter(node => node.nodeType === 1 && node.hasAttribute(selector));
const related = new Set(['aria-labelledby', 'aria-describedby']);

test('the v1 option is optional and accepts a boolean', async () => {
  const model = parseText('class Depot');
  assert.equal(validate(responsive(model)).ok, true);
  assert.equal(validate({ ...model, exportOptions: { svg: { responsiveColorScheme: 'auto' } } }).ok, false);
  assert.equal((await render(model)).responsive, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps the separately measured views and one deterministic accessible viewport`, async () => {
    const before = structuredClone(cargo);
    const result = await render(cargo, { renderer, metadata: true });
    const [light, dark] = await Promise.all(['light', 'dark'].map(colorScheme => render({
      ...cargo, colorScheme, exportOptions: { svg: { responsiveColorScheme: false } },
    }, { renderer })));
    assert.deepEqual(cargo, before);
    assert.equal(result.responsive.fallback, 'dark');
    for (const [scheme, reference] of [['light', light], ['dark', dark]]) {
      assert.equal(result.responsive[scheme].width, reference.width);
      assert.equal(result.responsive[scheme].height, reference.height);
      assert.deepEqual(result.responsive[scheme].layout, reference.layout);
      assert.deepEqual(result.responsive[scheme].document, reference.document);
    }
    assert.notEqual(light.height, dark.height);
    assert.equal(result.width, Math.max(light.width, dark.width));
    assert.equal(result.height, Math.max(light.height, dark.height));
    assert.deepEqual(result.document, dark.document);
    assert.deepEqual(result.layout, dark.layout);
    const root = readSvg(result.svg);
    const layers = viewLayers(root);
    assert.deepEqual(layers.map(el => [el.getAttribute(selector), el.getAttribute('display')]), [['dark', 'inline'], ['light', 'none']]);
    const nodes = [root, ...Array.from(root.getElementsByTagName('*'))];
    const ids = nodes.map(el => el.getAttribute('id')).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
    for (const el of nodes) for (const { name, value } of Array.from(el.attributes)) {
      if (related.has(name)) for (const id of value.split(/\s+/g)) assert.ok(ids.includes(id), id);
      for (const [, id] of value.matchAll(/url\(#([^\)]+)\)/g)) assert.ok(ids.includes(id), id);
    }
    assert.match(result.svg, /@media \(prefers-color-scheme:dark\)/);
    assert.match(result.svg, /@media \(prefers-color-scheme:light\)/);
    assert.equal(root.getElementsByTagName('script').length, 0);
    assert.deepEqual(extractDiagramMetadata(result.svg).model, validate(cargo).diagram);
    assert.equal(result.svg, (await render(cargo, { renderer, metadata: true })).svg);
  });

  test(`${renderer} selects one fallback across static formats`, async () => {
    const input = parseText('class "Depot [[https://example.org/cargo inspect]]" as Depot\nclass Driver\nDepot --> Driver : assign');
    const ordinary = await render({ ...input, colorScheme: 'dark' }, { renderer });
    const model = { ...responsive(input), colorScheme: 'dark' };
    const result = await render(model, { renderer, metadata: true });
    assert.deepEqual(svgToPng((await render(model, { renderer })).svg), svgToPng(ordinary.svg));
    assert.deepEqual(extractDiagramMetadata(svgToPng(result.svg)).model, validate(model).diagram);
    const areas = svg => svgToImageMap(svg).areas.map(area => [area.href, area.label]);
    assert.deepEqual(areas(result.svg), areas(ordinary.svg));
    const scene = svgToExcalidraw(result.svg), control = svgToExcalidraw(ordinary.svg);
    assert.equal(scene.scene.elements.length, control.scene.elements.length);
    assert.deepEqual(scene.sidecar.metadata.model, validate(model).diagram);
    for (const convert of [svgToVdx, svgToLatex]) {
      const selected = convert(result.svg), expected = convert(ordinary.svg);
      assert.deepEqual([selected.width, selected.height, selected.glyphCount, selected.linkCount],
        [expected.width, expected.height, expected.glyphCount, expected.linkCount]);
    }
    assert.match(svgToEps(result.svg), /^%!PS-Adobe/);
    assert.match((await svgToPdf(result.svg)).subarray(0, 8).toString(), /^%PDF-/);
  });

  test(`${renderer} pairs logical Sequence pages before computing the physical grid`, async () => {
    const input = parseText('participant Driver\nparticipant Depot\nDriver -> Depot: arrive\nnewpage Cargo loading\nDepot -> Driver: sign');
    const model = responsive({ ...input, exportOptions: { pages: { rows: 1, columns: 2, margin: 4 } } });
    const pages = await renderPages(model, { renderer, metadata: true });
    assert.deepEqual(pages.map(page => [page.page.number, page.page.logical.number]), [[1, 1], [2, 1], [3, 2], [4, 2]]);
    for (const page of pages) {
      const roots = readSvg(page.svg).getElementsByTagName('svg');
      const paired = Array.from(roots).find(el => el.hasAttribute('data-inkstick-responsive-color'));
      assert.equal(viewLayers(paired).length, 2);
      assert.equal(page.responsive.fallback, 'light');
      assert.deepEqual(extractDiagramMetadata(page.svg).model, validate(model).diagram);
      const raster = svgToPng(page.svg);
      assert.equal(raster.readUInt32BE(16), page.width);
      assert.equal(raster.readUInt32BE(20), page.height);
    }
  });
}
