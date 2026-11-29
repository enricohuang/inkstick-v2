import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  SvgExportOptionsSchema, diagram, documentSet, extractDiagramMetadata, parseModel, parseText, render, renderDocuments,
  rendererNames, renderPages, renderSvg, supportedUmlVersions, svgToPng, validate,
} from '../dist/index.js';

const open = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const alternatives = svg => {
  const root = open(svg);
  const title = root.getElementsByTagName('title')[0];
  const description = Array.from(root.childNodes).find(node => node.localName === 'desc');
  return { title: title.textContent, description: description?.textContent, titleId: title.getAttribute('id'),
    descId: description?.getAttribute('id'), labelledBy: root.getAttribute('aria-labelledby'), role: root.getAttribute('role') };
};
const example = options => diagram('class', options).class('Desk').class('Receipt').associate('Desk', 'Receipt').build();

test('exports strict canonical title and description with bounded plain text', () => {
  for (const svg of [{}, { title: '' }, { description: 'Values < 5 & visible' }]) {
    assert.equal(SvgExportOptionsSchema.safeParse(svg).success, true);
    assert.equal(validate({ type:'class', nodes:[{kind:'class',id:'Main'}], exportOptions:{ svg } }).ok, true);
  }
  for (const svg of [{ title: 4 }, { description: 'X'.repeat(8001) }, { origin: 'private' }])
    assert.equal(SvgExportOptionsSchema.safeParse(svg).success, false);
});

test('publishes SVG export options for diagrams and referenced document-set entries', async () => {
  const documentSchema = JSON.parse(await readFile(new URL('../schema/document-set-v1.json', import.meta.url), 'utf8'));
  const name = documentSchema.$defs.DocumentEntry.properties.diagram.$ref;
  assert.equal(name, 'diagram-v1.json');
  const schema = JSON.parse(await readFile(new URL(`../schema/${name}`, import.meta.url), 'utf8'));
  assert.equal(schema.$defs.ExportOptions.properties.svg.$ref, '#/$defs/SvgExportOptions');
  const properties = schema.$defs.SvgExportOptions.properties;
  assert.deepEqual(Object.keys(properties), ['title', 'description', 'dimensionStyle', 'hoverColor', 'interactive', 'responsiveColorScheme', 'textWidths']);
  assert.equal(properties.title.maxLength, 8000);
  assert.equal(properties.responsiveColorScheme.type, 'boolean');
});

test('supplies root alternatives for the canonical drawing title and description', async () => {
  const model = example({title:'Visible heading',description:'Stored summary'});
  const alt = alternatives(await renderSvg(model));
  assert.equal(alt.title, 'Visible heading');
  assert.equal(alt.description, 'Stored summary');
  assert.equal(alt.role, 'img');
  assert.equal(alt.labelledBy, 'inkstick-title inkstick-desc');
  const fallback = alternatives(await renderSvg(example()));
  assert.equal(fallback.description, 'Elements: Desk (class), Receipt (class). Relationships: Desk association Receipt.');
});

test('supplies family defaults when titles and descriptions are absent', async () => {
  for (const [source, family, description] of [
    ['class Main','class','Elements: Main (class). Relationships: .'],
    ['A -> B : Ready','sequence','Participants: A, B.'],
  ]) {
    const alt = alternatives(await renderSvg(source));
    assert.equal(alt.title, `${family} diagram`);
    assert.equal(alt.description, description);
  }
});

test('uses the plain text meaning of a Creole heading as its default title', async () => {
  const picture = await renderSvg(example({ title:'**Warehouse** //entry//', textFormat:'creole' }));
  assert.equal(alternatives(picture).title, 'Warehouse entry');
});

test('shares canonical values between JSON and the JavaScript builder across UML versions', () => {
  for (const umlVersion of supportedUmlVersions) {
    const svg = { title: 'Audit view', description: 'Receipt flow' };
    const built = example({ umlVersion, exportOptions:{ svg } });
    assert.deepEqual(parseModel(JSON.parse(JSON.stringify(built))).exportOptions.svg, svg);
    assert.equal(built.umlVersion, umlVersion);
  }
});

test('uses XML text escaping once and retains the measured heading', async () => {
  const fields = { title:'Notes <review> & "board"', description:'Items > 5 & receipt\tcode' };
  for (const renderer of rendererNames) {
    const result = await renderSvg(example({ title:'Visible heading', exportOptions:{ svg:fields } }), { renderer });
    const root = open(result);
    assert.match(result, /Notes &lt;review&gt; &amp; &quot;board&quot;/);
    assert.equal(root.getElementsByTagName('review').length, 0);
    assert.equal(alternatives(result).title, fields.title);
    assert.equal(alternatives(result).description, fields.description);
    assert.doesNotMatch(result, /\t/);
    assert.ok(Array.from(root.getElementsByTagName('text')).some(node => node.textContent === 'Visible heading'));
  }
});

test('keeps explicit empty overrides across ordinary SVG and physical tiles', async () => {
  const model = example({ title:'Visible', description:'Stored', exportOptions:{ svg:{ title:'', description:'' }, pages:{columns:2,rows:1} } });
  for (const svg of [await renderSvg(model), ...(await renderPages(model)).map(page=>page.svg)]) {
    const alt = alternatives(svg);
    assert.equal(alt.title, '');
    assert.equal(alt.description, '');
  }
});

test('derives deterministic IDs from accessible fields with independent overrides', async () => {
  const one = example({ description:'Stored summary', exportOptions:{ svg:{ title:'Dispatch board' } } });
  const another = { ...one, exportOptions:{ svg:{ title:'Receipt board' } } };
  const original = alternatives(await renderSvg(one));
  assert.deepEqual(alternatives(await renderSvg(one)), original);
  assert.notEqual(alternatives(await renderSvg(another)).titleId, original.titleId);
  assert.equal(original.description, 'Stored summary');
  assert.equal(original.labelledBy, `${original.titleId} ${original.descId}`);
});

test('keeps measured layout and PNG pixels the same with either renderer', async () => {
  const model = example({ title:'Visible', seed:17 });
  const input = { ...model, exportOptions:{ svg:{ title:'Description view', description:'Receipt' } } };
  for (const renderer of rendererNames) {
    const original = await render(model, { renderer }), described = await render(input, { renderer });
    assert.deepEqual(described.layout, original.layout);
    assert.deepEqual(described.document, original.document);
    assert.deepEqual(svgToPng(described.svg), svgToPng(original.svg));
  }
});

test('propagates explicit descriptions to tiles and preserves default tile numbering', async () => {
  const model = example({ exportOptions:{ svg:{ description:'Page <note> & detail' }, pages:{ columns:2, rows:1 } } });
  const pages = await renderPages(model);
  assert.deepEqual(pages.map(page => alternatives(page.svg).title), ['Diagram page 1 of 2','Diagram page 2 of 2']);
  assert.deepEqual(pages.map(page => alternatives(page.svg).description), ['Page <note> & detail','Page <note> & detail']);
});

test('propagates overrides through logical Sequence pages and named document exports', async () => {
  const base = parseText('A -> B : Setup\nnewpage Follow-up\nB --> A : Delivered');
  const model = { ...base, exportOptions:{ svg:{ title:'Dispatch stages', description:'One request and one response' } } };
  const pages = await renderPages(model, { metadata:true });
  assert.equal(pages.length, 2);
  const collection = documentSet().document('dispatch',model,{sourceId:'FLOW'}).build();
  const [selected] = await renderDocuments(collection, { document:'FLOW',page:2,format:'svg',metadata:true });
  for (const view of [...pages, selected]) {
    assert.equal(alternatives(view.svg).title, 'Dispatch stages');
    assert.equal(alternatives(view.svg).description, 'One request and one response');
    assert.equal(extractDiagramMetadata(view.svg).model.exportOptions.svg.title, 'Dispatch stages');
  }
});

test('preserves SVG override data through embeddable image source metadata', async () => {
  const model = example({ exportOptions:{ svg:{ title:'Prepared for viewing' } } });
  for (const renderer of rendererNames) {
    const svg = await renderSvg(model, { renderer, metadata:true });
    const record = extractDiagramMetadata(svg);
    assert.equal(record.model.exportOptions.svg.title, 'Prepared for viewing');
    assert.equal(open(svg).getAttribute('data-renderer'), renderer);
  }
});

test('runs the authored SVG description example without mutating its visible title', async () => {
  const fixture = JSON.parse(await readFile(new URL('../examples/svg-accessibility.json', import.meta.url), 'utf8'));
  const picture = await renderSvg(fixture, { metadata:true });
  assert.equal(alternatives(picture).title, 'Dispatch desk and receipt');
  assert.equal(extractDiagramMetadata(picture).model.title, 'Dispatch workflow');
});
