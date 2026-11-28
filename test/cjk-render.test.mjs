import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseText, render, rendererNames, renderPages, renderSvg, renderText,
  svgToEps, svgToExcalidraw, svgToImageMap, svgToLatex, svgToPdf, svgToPng, svgToVdx,
} from '../dist/index.js';
import { getDiagramRenderingBackend, getRenderingBackend } from '../dist/render/backend.js';
import { cjkFont, cjkFontForGrapheme } from '../dist/render/cjk-fonts.js';
import { wrapMeasured } from '../dist/render/text.js';

const toRoot = (svg) => new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
const elements = (svg, tag) => Array.from(toRoot(svg).getElementsByTagName(tag));
const written = (svg) => elements(svg,'text');
const glyphs = (svg) => written(svg).filter(row=>row.getAttribute('font-family')?.startsWith('Inkstick CJK '));
const fontName = char => 'Inkstick CJK ' + (char.codePointAt(0)>>>8).toString(16).toUpperCase().padStart(4,'0');
const graph = (label, settings) => diagram('class',settings).class('Storage',label).build();
const metrics = (model, renderer) => getDiagramRenderingBackend(model,{renderer}).text;
const close = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8,`${actual} versus ${expected}`);

test('selects a single verified subset for a Kana base and shared combining mark', () => {
  assert.equal(cjkFontForGrapheme('カ\u3099').family,'Inkstick CJK 0030');
  assert.equal(cjkFontForGrapheme('カ\u3099'),cjkFont('Inkstick CJK 0030'));
  assert.equal(cjkFontForGrapheme('カ\u200d庫'),undefined);
});

test('measures Han, Kana and Hangul with the same face selected for drawing', () => {
  for (const renderer of rendererNames) for (const character of ['庫','カ','재']) {
    const text = metrics(graph(character),renderer);
    const {font} = cjkFont(fontName(character));
    const expected = font.layout(character).positions[0].xAdvance*17/font.unitsPerEm;
    close(text.measure(character),expected);
  }
});

test('keeps the primary face for an ordinary caption', async () => {
  for (const renderer of rendererNames) {
    const model = graph('Café');
    const svg = await renderSvg(model,{renderer});
    assert.equal(glyphs(svg).length,0);
    assert.equal(metrics(model,renderer).measure('Café'),getRenderingBackend(renderer).text.measure('Café'));
    assert.doesNotMatch(svg,/data-inkstick-cjk-license/);
  }
});

test('uses fallback for the CJK portions of mixed source labels in both styles', async () => {
  for (const renderer of rendererNames) {
    const svg = await renderSvg('class "Bay 庫 A カ 재" as Storage',{renderer});
    assert.deepEqual(glyphs(svg).map(row=>row.textContent),['庫','カ','재']);
    const primary = getRenderingBackend(renderer).text.family;
    assert.ok(written(svg).some(row=>row.textContent.includes('Bay')&&row.getAttribute('font-family')===primary));
  }
});

test('embeds the exact bytes of the used subsets with the complete license', async () => {
  const svg = await renderSvg(graph('庫カ재'));
  const css = elements(svg,'style').map(row=>row.textContent).join('');
  for (const value of '庫カ재') {
    const {family,bytes} = cjkFont(fontName(value));
    assert.ok(css.includes(`font-family:'${family}';src:url(data:font/ttf;base64,${bytes.toString('base64')})`));
  }
  const attribution = elements(svg,'metadata').find(row=>row.hasAttribute('data-inkstick-cjk-license'));
  const license = await readFile(new URL('../third_party/xiaolai/LICENSE', import.meta.url),'utf8');
  assert.ok(attribution.textContent.endsWith(license));
});

test('keeps combining sequences together during wrapping and paint', async () => {
  const syllable = 'カ\u3099';
  const model = graph(syllable);
  const text = metrics(model,'inkstick');
  const rows = wrapMeasured(syllable.repeat(2),text.measure(syllable)+1e-6,text);
  assert.deepEqual(rows,[syllable,syllable]);
  assert.equal(glyphs(await renderSvg(model))[0].textContent,syllable);
});

test('uses the same fallback in class compartments when a label specifies monospace', async () => {
  const input = graph('<font:monospace>A庫</font>',{textFormat:'creole'});
  const svg = await renderSvg(input);
  assert.equal(glyphs(svg)[0].textContent,'庫');
  assert.ok(written(svg).some(row=>row.getAttribute('font-family')==='Inkstick Mono'&&row.textContent==='A'));
});

test('retains links, glyph extents and map coordinates across multiple font runs', async () => {
  const svg = await renderSvg(graph('[[#shelf Shelf 庫]]',{textFormat:'creole'}));
  const area = svgToImageMap(svg).areas.find(entry=>entry.href==='#shelf');
  assert.ok(area);
  assert.ok(area.coords[2]>area.coords[0]);
  assert.ok(elements(svg,'a').some(row=>row.textContent.includes('庫')));
});

test('uses measured CJK advances in structured document cells', async () => {
  const svg = await renderSvg(graph('Inventory',{textFormat:'creole',title:'|= Shelf |= Count |\n| 庫 | 3 |'}));
  const rows = elements(svg,'g').filter(row=>row.getAttribute('data-rich-block')==='table');
  assert.equal(rows.length,2);
  const [cell] = Array.from(rows[1].getElementsByTagName('text'));
  assert.equal(cell.textContent,'庫');
  assert.equal(cell.getAttribute('font-family'),fontName('庫'));
});

test('shares a single width sample across Latin and Han portions of a token', async () => {
  const input = graph('A庫',{exportOptions:{svg:{textWidths:{'A庫':'II'}}}});
  const text = metrics(input,'inkstick');
  close(text.measure('A庫'),getRenderingBackend().text.measure('II'));
  const svg = await renderSvg(input);
  const a = written(svg).find(row=>row.textContent==='A'), han = glyphs(svg)[0];
  const scale = (row) => /scale\(([^ ]+) 1\)/.exec(row.getAttribute('transform'))?.[1];
  assert.ok(scale(han));
  assert.equal(scale(a),scale(han));
});

test('uses CJK sample glyphs to reserve a tab stop', () => {
  const input = graph('庫',{exportOptions:{svg:{textWidths:{' ':'庫'}}}});
  const text = metrics(input,'inkstick');
  close(text.measure('庫\t庫'),9*text.measure('庫'));
});

test('changes raster ink for different CJK labels at the same metrics', async () => {
  for (const renderer of rendererNames) {
    const one = await renderSvg(graph('庫'),{renderer}), two = await renderSvg(graph('店'),{renderer});
    assert.notDeepEqual(svgToPng(one),svgToPng(two));
    assert.equal(toRoot(one).getAttribute('width'),toRoot(two).getAttribute('width'));
  }
});

test('keeps selectable PDF faces and visual vector exports with diagram-authored text', async () => {
  const svg = await renderSvg(graph('庫 カ 재'));
  const pdf = await svgToPdf(svg);
  for (const name of ['InkstickCJK005E','InkstickCJK0030','InkstickCJK00C7'])
    assert.ok(pdf.includes(Buffer.from(name)));
  assert.match(svgToEps(svg),/EPSF-3\.0/);
  assert.ok(svgToLatex(svg).glyphCount >= 3);
  assert.ok(svgToVdx(svg).glyphCount >= 3);
});

test('preserves canonical text and the single font notice in editable output', async () => {
  const svg = await renderSvg('class "庫" as Storage',{metadata:true,renderer:'excalidraw'});
  const scene = svgToExcalidraw(svg);
  assert.equal(scene.sidecar.metadata.model.nodes[0].label,'庫');
  assert.ok(scene.sidecar.fallbacks.some(row=>row.reason.includes('typography')));
  assert.equal(scene.sidecar.notices.filter(row=>row.attributes['data-inkstick-cjk-license']==='true').length,1);
});

test('preserves label resources across logical Sequence pages', async () => {
  const source = 'participant "庫" as Storage\nStorage -> Desk : 対応\nnewpage Follow up\nDesk --> Storage : 재고';
  const views = await renderPages(source);
  assert.equal(views.length,2);
  assert.ok(views.every(row=>glyphs(row.svg).some(mark=>mark.textContent==='庫')));
});

test('keeps resource identity inside nested responsive physical tiles', async () => {
  const diagram = graph('倉庫',{exportOptions:{pages:{columns:2,rows:1},svg:{dimensionStyle:false}}});
  const pages = await renderPages(diagram);
  assert.equal(pages.length,2);
  for (const page of pages) {
    assert.ok(glyphs(page.svg).length>0);
    assert.ok(svgToPng(page.svg).length>0);
    assert.equal(elements(page.svg,'metadata').filter(row=>row.hasAttribute('data-inkstick-cjk-license')).length,1);
  }
});

test('uses the same fallback for Timing track and state captions', async () => {
  const source = 'robust "庫" as Storage\n@0\nStorage is カ\n@2\nStorage is 재\n@4';
  const image = await render(source);
  const words = glyphs(image.svg).map(row=>row.textContent);
  for (const character of ['庫','カ','재']) assert.ok(words.includes(character));
});

test('preserves source references and seed when using the fallback', async () => {
  const source = 'class "倉庫" as Storage\nclass "注文" as Order\nStorage -- Order';
  const first = await renderSvg(source,{metadata:true});
  assert.equal(await renderSvg(source,{metadata:true}),first);
  assert.equal(extractDiagramMetadata(first).source,source);
  assert.deepEqual(extractDiagramMetadata(first).model,parseText(source));
});

test('retains the independent terminal cell policy', async () => {
  const result = await renderText('class "倉庫" as Storage');
  assert.match(result.text,/倉庫/);
  assert.doesNotMatch(result.text,/Inkstick CJK/);
});

test('renders the two runnable diagram examples in both drawing styles', async () => {
  for (const example of ['cjk-class','cjk-sequence']) {
    const source = await readFile(new URL(`../examples/${example}.ink`,import.meta.url),'utf8');
    for (const renderer of rendererNames) {
      const svg = await renderSvg(source,{renderer});
      assert.ok(glyphs(svg).length>3);
      assert.ok(svgToPng(svg).length>0);
    }
  }
});
