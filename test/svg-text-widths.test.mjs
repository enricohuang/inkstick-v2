import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, layoutGraph, render, rendererNames, renderPages, renderSvg,
  renderText, svgToPdf, svgToPng, SvgExportOptionsSchema, TextWidthsSchema,
} from '../dist/index.js';
import { textWidthMatcher } from '../dist/text-widths.js';
import { getRenderingBackend } from '../dist/render/backend.js';
import { wrapMeasured } from '../dist/render/text.js';

const widths = (value) => ({svg:{textWidths:value}});
const graph = (value, options) => diagram('class', options).class('Dial', value).class('Receipt').associate('Dial','Receipt').build();
const root = (svg) => new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
const written = (svg) => Array.from(root(svg).getElementsByTagName('text'));
const glyph = (svg, text) => written(svg).find(node => node.textContent===text && node.hasAttribute('data-rich-run'));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected)<1e-8,`${actual} differs from ${expected}`);

test('validates literal Unicode tables and the empty-sample extension', () => {
  assert.equal(TextWidthsSchema.safeParse({'Ω':'XX','A😀B':'I','A':''}).success,true);
  for (const sample of [{ '':'X' }, {A:'\n'}, {'\t':'X'}, {A:'\ud800'}, {A:'\uffff'}, {A:'X'.repeat(513)}, {A:12}])
    assert.equal(TextWidthsSchema.safeParse(sample).success,false);
  assert.equal(SvgExportOptionsSchema.safeParse({textWidths:{'Ω':'XX'}}).success,true);
});

test('bounds the public schema and canonical table at 512 entries', async () => {
  const input = Object.fromEntries(Array.from({length:513},(_,index)=>['T'+index,'x']));
  assert.equal(TextWidthsSchema.safeParse(input).success,false);
  delete input.T512;
  assert.equal(TextWidthsSchema.safeParse(input).success,true);
  const schema = JSON.parse(await readFile(new URL('../schema/diagram-v1.json',import.meta.url),'utf8'));
  assert.equal(schema.$defs.TextWidths.maxProperties,512);
});

test('takes the longest original sequence independently of declaration order', () => {
  for (const input of [{A:'X',AB:'Y',ABC:'Z'}, {ABC:'Z',AB:'Y',A:'X'}]) {
    const tokens = textWidthMatcher(input)('ABCAAB');
    assert.deepEqual(tokens,[{text:'ABC',sample:'Z'},{text:'A',sample:'X'},{text:'AB',sample:'Y'}]);
  }
});

test('matches entire Unicode code points and preserves unmatched text', () => {
  const tokens = textWidthMatcher({'😀':'I','😀B':'Q'})('a😀B Ω 😀c');
  assert.deepEqual(tokens,[{text:'a'},{text:'😀B',sample:'Q'},{text:' Ω '},{text:'😀',sample:'I'},{text:'c'}]);
});

test('measures each sample once with the selected bundled font', () => {
  for (const renderer of rendererNames) {
    const original = getRenderingBackend(renderer).text;
    const changed = getRenderingBackend(renderer,'plain',{'A':'M','M':'MM'}).text;
    close(changed.measure('A'),original.measure('M'));
    close(changed.measure('M'),original.measure('MM'));
    close(changed.measure('AM'),original.measure('M')+original.measure('MM'));
  }
});

test('both renderers scale the actual glyph into its supplied width', async () => {
  for (const renderer of rendererNames) {
    const svg = await renderSvg(graph('Ω',{exportOptions:widths({'Ω':'XXXXX'})}),{renderer});
    const node = glyph(svg,'Ω');
    assert.ok(node);
    const scale = Number(/scale\(([0-9.eE+-]+) 1\)/.exec(node.getAttribute('transform'))[1]);
    const face = getRenderingBackend(renderer).text;
    close(scale,face.measure('XXXXX')/face.measure('Ω'));
    assert.equal(written(svg).some(row=>row.textContent==='XXXXX'),false);
  }
});

test('keeps ordinary bytes when the configured targets are absent', async () => {
  const ordinary = await renderSvg(graph('Dial',{seed:31}));
  const changed = await renderSvg(graph('Dial',{seed:31,exportOptions:widths({'Ω':'XX'})}));
  assert.equal(changed,ordinary);
});

test('expands a measured graph width while preserving its label and relationship model', async () => {
  const input = graph('Dial ΩΩ ΩΩ ΩΩ',{seed:17});
  const model = {...input,exportOptions:widths({'Ω':'XXXX'})};
  for (const renderer of rendererNames) {
    const before = await render(input,{renderer});
    const after = await render(model,{renderer,metadata:true});
    assert.notDeepEqual(after.layout.nodes[0].header,before.layout.nodes[0].header);
    assert.deepEqual(await layoutGraph(model,{renderer}),after.layout);
    assert.deepEqual(extractDiagramMetadata(after.svg).model.edges,input.edges);
    assert.equal(extractDiagramMetadata(after.svg).model.nodes[0].label,input.nodes[0].label);
  }
});

test('supports explicit zero advance while retaining text and portable output', async () => {
  const input = graph('A',{exportOptions:widths({A:''})});
  const picture = await renderSvg(input);
  assert.match(glyph(picture,'A').getAttribute('transform'),/scale\(0 1\)/);
  assert.ok(svgToPng(picture).length>0);
  assert.match((await svgToPdf(picture)).subarray(0,8).toString(),/^%PDF/);
});

test('uses cell advances to wrap longest matches without breaking the target', () => {
  const metrics = getRenderingBackend('inkstick','plain',{AB:'XXXXX'}).text;
  const limit = metrics.measure('AB');
  assert.deepEqual(wrapMeasured('ABAB',limit,metrics),['AB','AB']);
  assert.deepEqual(wrapMeasured('A AB B',limit,metrics),['A','AB','B']);
});

test('measures tab stops in the same font and applies the literal space sample', () => {
  const base = getRenderingBackend('inkstick').text;
  const metrics = getRenderingBackend('inkstick','plain',{' ':'MMMM','Ω':'X'}).text;
  close(metrics.measure('Ω\tΩ'),8*base.measure('MMMM')+base.measure('X'));
});

test('keeps the bundled monospaced face and formatting when reserving a cell', async () => {
  const input = graph('<font:monospace>M</font> <b>Ω</b>',{textFormat:'creole',exportOptions:widths({M:'II','Ω':'X'})});
  const svg = await renderSvg(input);
  assert.equal(glyph(svg,'M').getAttribute('font-family'),'Inkstick Mono');
  assert.ok(glyph(svg,'Ω').hasAttribute('stroke-width'));
  assert.match(glyph(svg,'M').getAttribute('transform'),/scale\(2 1\)/);
});

test('places a configured glyph in a structured Creole table', async () => {
  const input = graph('Dial',{textFormat:'creole',title:'|= Device |= Code |\n| Dial | Ω |',exportOptions:widths({'Ω':'XXXX'})});
  const svg = await renderSvg(input);
  assert.ok(Array.from(root(svg).getElementsByTagName('g')).some(row=>row.getAttribute('data-rich-block')==='table'));
  assert.match(glyph(svg,'Ω').getAttribute('transform'),/scale\(/);
});

test('uses the width cells on each measured Sequence logical page', async () => {
  const make = () => diagram('sequence',{exportOptions:widths({'Ω':'XXXXX'})}).participant('Dial','Dial Ω').participant('Desk')
    .message('Dial','Desk','Ready').pageBreak('Receipt').message('Desk','Dial','Done');
  const pages = await renderPages(make());
  assert.equal(pages.length,2);
  for (const page of pages) assert.ok(glyph(page.svg,'Ω'));
  assert.equal(pages[0].layout.lifelines[0].x,pages[1].layout.lifelines[0].x);
});

test('uses selected width samples in Timing track captions', async () => {
  const fixture = JSON.parse(await readFile(new URL('../examples/timing.json',import.meta.url),'utf8'));
  fixture.tracks[0].label = 'Signal Ω';
  fixture.exportOptions = widths({'Ω':'XXXXX'});
  for (const renderer of rendererNames) assert.ok(glyph(await renderSvg(fixture,{renderer}),'Ω'));
});

test('retains terminal text while the visual exports use the width cells', async () => {
  const input = graph('Dial Ω');
  const changed = {...input,exportOptions:widths({'Ω':'XXXX'})};
  assert.equal((await renderText(changed)).text,(await renderText(input)).text);
  assert.ok(glyph(await renderSvg(changed),'Ω'));
});

test('keeps the unmodified model title and normal line height with width-only captions', async () => {
  const input = graph('Dial',{title:'Dial Ω'});
  const ordinary = await render(input);
  const sampled = await render({...input,exportOptions:widths({'Ω':'XXX'})},{metadata:true});
  assert.equal(sampled.document.title?.height,ordinary.document.title?.height);
  assert.equal(extractDiagramMetadata(sampled.svg).model.title,input.title);
  assert.ok(glyph(sampled.svg,'Ω'));
});

test('renders the runnable JSON width example with authored glyphs in both styles', async () => {
  const raw = JSON.parse(await readFile(new URL('../examples/svg-text-widths.json',import.meta.url),'utf8'));
  for (const renderer of rendererNames) {
    const image = await render(raw,{renderer,metadata:true});
    assert.ok(glyph(image.svg,'Ω'));
    assert.ok(glyph(image.svg,'M'));
    assert.equal(extractDiagramMetadata(image.svg).model.exportOptions.svg.textWidths.AB,'IV');
  }
});
