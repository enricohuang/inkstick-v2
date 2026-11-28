import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, parseText, render, rendererNames, renderPages, renderSvg, svgToPng } from '../dist/index.js';

const interactive = {svg:{interactive:true}};
const model = (options) => diagram('sequence',options).participant('Courier').participant('Desk')
  .message('Courier','Desk','Collect parcel').message('Desk','Courier','Ready',{kind:'reply'});
const attr = 'data-svg-header';
const initialAttr = 'data-svg-header-initial';
const xml = (svg) => new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
const headers = (svg, attribute = attr) => Array.from(xml(svg).getElementsByTagName('g')).filter(row=>row.hasAttribute(attribute));
const cohort = (svg) => headers(svg,initialAttr).map(row=>row.getAttribute('data-participant'));
const paths = (svg) => Array.from(xml(svg).getElementsByTagName('path')).map(row=>row.getAttribute('d'));

test('omits the runtime and header marks on default and explicitly passive exports', async () => {
  const source = await renderSvg(model());
  assert.equal(await renderSvg(model({exportOptions:{svg:{interactive:false}}})),source);
  assert.equal(headers(source).length,0);
  assert.equal(xml(source).getElementsByTagName('script').length,0);
});

test('exposes initial measured participant headings and a self-contained runtime in both styles', async () => {
  for (const renderer of rendererNames) {
    const result = await render(model({exportOptions:interactive}),{renderer});
    const root = xml(result.svg);
    assert.equal(root.getAttribute('data-inkstick-interactive'),'sequence');
    assert.equal(root.getAttribute('role'),'group');
    assert.deepEqual(cohort(result.svg),['Courier','Desk']);
    assert.deepEqual(headers(result.svg).map(row=>Number(row.getAttribute(attr))),result.layout.lifelines.map(line=>line.headerY));
    assert.equal(root.getElementsByTagName('script').length,1);
    assert.match(root.getElementsByTagName('script')[0].textContent,/Follow participant headers/);
  }
});

test('keeps geometry, exact drawn paths and passive PNG bytes equal', async () => {
  for (const renderer of rendererNames) {
    const ordinary = await render(model({seed:51}),{renderer});
    const focus = await render(model({seed:51,exportOptions:interactive}),{renderer});
    assert.deepEqual(focus.layout,ordinary.layout);
    assert.deepEqual(focus.document,ordinary.document);
    assert.deepEqual(paths(focus.svg),paths(ordinary.svg));
    assert.deepEqual(svgToPng(focus.svg),svgToPng(ordinary.svg));
  }
});

test('uses the measured mainframe displacement and excludes footboxes', async () => {
  const image = await render(model({exportOptions:interactive}).mainframe('Handoff'));
  assert.ok(image.layout.mainframe);
  assert.ok(Number(headers(image.svg)[0].getAttribute(attr))>32);
  assert.deepEqual(cohort(image.svg),['Courier','Desk']);
  assert.ok(Array.from(xml(image.svg).getElementsByTagName('g')).filter(row=>row.hasAttribute('data-footbox')).length>0);
  assert.ok(headers(image.svg).every(row=>!row.hasAttribute('data-footbox')));
});

test('keeps a late creation in its actual position and outside the initial header band', async () => {
  const input = model({exportOptions:interactive}).participant('Locker')
    .message('Desk','Locker','Open',{kind:'create'}).message('Locker','Desk','Ready');
  const {svg,layout} = await render(input);
  const born = headers(svg).find(row=>row.getAttribute('data-participant')==='Locker');
  assert.equal(Number(born.getAttribute(attr)),layout.lifelines[2].headerY);
  assert.deepEqual(cohort(svg),['Courier','Desk']);
  assert.equal(born.hasAttribute(initialAttr),false);
});

test('keeps branch-local creations out of the pinned header band', async () => {
  const input = diagram('sequence',{exportOptions:interactive}).participant('Desk').participant('Locker').fragment('alt',[
    {guard:'First',build: b=>b.message('Desk','Locker','Open',{kind:'create'}).destroy('Locker')},
    {guard:'Second',build: b=>b.message('Desk','Locker','Recover',{kind:'create'})},
  ]);
  const svg = await renderSvg(input);
  assert.equal(headers(svg).filter(row=>row.getAttribute('data-participant')==='Locker').length,2);
  assert.deepEqual(cohort(svg),['Desk']);
});

test('keeps the logical page and lifetime cohort on both sides of a page break', async () => {
  const graph = model({exportOptions:interactive}).participant('Locker').pageBreak('Open')
    .message('Desk','Locker','Create',{kind:'create'}).message('Locker','Desk','Ready').pageBreak('Close')
    .message('Desk','Locker','Remove',{kind:'destroy'});
  const pages = await renderPages(graph);
  assert.deepEqual(pages.map(row=>row.page.logical.number),[1,2,3]);
  assert.deepEqual(pages.map(row=>cohort(row.svg)),[['Courier','Desk'],['Courier','Desk'],['Courier','Desk']]);
  assert.ok(headers(pages[1].svg).some(row=>row.getAttribute('data-participant')==='Locker'));
  assert.ok(headers(pages[0].svg).every(row=>row.getAttribute('data-participant')!=='Locker'));
  assert.match(pages[2].svg,/data-sequence-destruction="Locker"/);
});

test('preserves actor drawings and displayed text in followable headers', async () => {
  const input = diagram('sequence',{exportOptions:interactive}).participant('Courier','Field courier',{kind:'actor'}).participant('Locker')
    .message('Courier','Locker','Collect');
  const svg = await renderSvg(input);
  assert.deepEqual(cohort(svg),['Courier','Locker']);
  const actor = headers(svg)[0];
  assert.match(actor.textContent,/Field courier/);
  assert.ok(actor.getElementsByTagName('path').length>0);
});

test('keeps links and rich runs in the same measured header group', async () => {
  const input = diagram('sequence',{textFormat:'creole',exportOptions:interactive})
    .participant('Desk','[[#locker Desk]]').participant('Locker').message('Desk','Locker','Open');
  const heading = headers(await renderSvg(input))[0];
  const anchor = heading.getElementsByTagName('a')[0];
  assert.equal(anchor.getAttribute('href'),'#locker');
  assert.equal(anchor.getElementsByTagName('text')[0].textContent,'Desk');
  assert.equal(anchor.getElementsByTagName('title')[0].textContent,'#locker');
});

test('writes roles and the script in the measured nested tile', async () => {
  const input = model({exportOptions:{...interactive,pages:{columns:2,rows:1}}});
  const pages = await renderPages(input);
  assert.equal(pages.length,2);
  for (const page of pages) {
    const outer = xml(page.svg), inner = outer.getElementsByTagName('svg')[0];
    assert.equal(outer.getAttribute('role'),'group');
    assert.equal(inner.getAttribute('data-inkstick-interactive'),'sequence');
    assert.equal(inner.getElementsByTagName('script').length,1);
    assert.deepEqual(cohort(page.svg),['Courier','Desk']);
  }
});

test('combines responsive sizing, accessible alternatives and hover with header follow', async () => {
  const input = model({exportOptions:{dpi:144,svg:{interactive:true,dimensionStyle:false,hoverColor:'blue',title:'Parcel pickup'}}});
  const result = await render(input);
  const root = xml(result.svg);
  assert.equal(root.hasAttribute('width'),false);
  assert.equal(root.getAttribute('data-inkstick-hover'),'#0000ff');
  assert.equal(root.getAttribute('data-export-dpi'),'144');
  assert.equal(root.getElementsByTagName('title')[0].textContent,'Parcel pickup');
  assert.deepEqual(cohort(result.svg),['Courier','Desk']);
});

test('includes a labelled group and no header candidates for an intentional empty interaction', async () => {
  const picture = await renderSvg('@startuml\n!pragma svgInteractive true\n@enduml');
  assert.equal(xml(picture).getAttribute('role'),'group');
  assert.equal(xml(picture).getAttribute('data-inkstick-interactive'),'sequence');
  assert.deepEqual(cohort(picture),[]);
});

test('keeps effects local to each named logical view of a source diagram', async () => {
  const source = '@startuml\n!pragma svgInteractive true\nCourier -> Desk : Collect\nnewpage Receipt\nDesk --> Courier : Ready\n@enduml';
  const pages = await renderPages(source);
  assert.deepEqual(pages.map(row=>cohort(row.svg)),[['Courier','Desk'],['Courier','Desk']]);
  assert.equal(pages[1].page.logical.title,'Receipt');
  assert.equal(xml(pages[1].svg).getElementsByTagName('script').length,1);
});

test('round trips the canonical interaction flag without browser state', async () => {
  const source = '!pragma svgInteractive true\nCourier -> Desk : Collect';
  const svg = await renderSvg(source,{metadata:true});
  const record = extractDiagramMetadata(svg);
  assert.equal(record.source,source);
  assert.equal(record.model.exportOptions.svg.interactive,true);
  assert.deepEqual(parseText(source).events,record.model.events);
  const root = xml(svg);
  assert.equal(root.hasAttribute('data-svg-ready'),false);
  assert.equal(Array.from(root.getElementsByTagName('g')).some(row=>row.hasAttribute('data-svg-pin')),false);
});

test('keeps Timing presentation free of Sequence controls', async () => {
  const svg = await renderSvg('!pragma svgInteractive true\nrobust Signal\n@0\nSignal is ready\n@2');
  assert.equal(xml(svg).getElementsByTagName('script').length,0);
  assert.deepEqual(cohort(svg),[]);
});

test('runs the example in both drawing styles with a complete scrollable interaction', async () => {
  const source = await readFile(new URL('../examples/svg-sequence-follow.ink',import.meta.url),'utf8');
  for (const renderer of rendererNames) {
    const image = await render(source,{renderer});
    assert.deepEqual(cohort(image.svg),['Courier','Desk','Locker']);
    assert.equal(image.layout.rows.length,11);
    assert.ok(image.height>600);
  }
});
