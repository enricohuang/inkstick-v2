import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  SvgExportOptionsSchema, compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver,
  diagram, extractDiagramMetadata, parseText, render, rendererNames, renderPages, renderSvg, svgToPng,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const uml = (...lines) => rows('@startuml', ...lines, '@enduml');
const command = '!pragma svgInteractive true';
const path = 'exportOptions.svg.interactive';
const nodeAttr = 'data-svg-focus-node';
const edgeAttr = 'data-svg-focus-owners';
const contextAttr = 'data-svg-focus-context';
const read = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const groups = (root, attribute) => Array.from(root.getElementsByTagName('g')).filter(row=>row.hasAttribute(attribute));
const values = (root, attribute) => groups(root, attribute).map(row=>row.getAttribute(attribute));
const model = (options) => diagram('class',options).class('A').class('B').class('C')
  .associate('A','B',{label:'assigns'}).associate('B','C').build();
const flags = {svg:{interactive:true}};

function compile(source, options) {
  const result = compileText(source, options);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result;
}

test('accepts only a Boolean interaction option in canonical input', () => {
  for (const interactive of [true,false]) assert.equal(SvgExportOptionsSchema.safeParse({interactive}).success,true);
  for (const interactive of ['true',1,null]) assert.equal(SvgExportOptionsSchema.safeParse({interactive}).success,false);
});

test('leaves an ordinary graph unchanged for explicit false', async () => {
  const implicit = await renderSvg(model());
  assert.equal(await renderSvg(model({exportOptions:{svg:{interactive:false}}})), implicit);
  assert.equal(read(implicit).getAttribute('role'),'img');
  assert.equal(read(implicit).getElementsByTagName('script').length,0);
});

test('exposes a scoped inline runtime and the visible graph identities in both renderers', async () => {
  for (const renderer of rendererNames) {
    const root = read(await renderSvg(model({exportOptions:flags}),{renderer}));
    assert.equal(root.getAttribute('data-inkstick-interactive'),'class');
    assert.equal(root.getAttribute('role'),'group');
    assert.deepEqual(values(root,nodeAttr),['A','B','C']);
    assert.ok(values(root,edgeAttr).includes('["A","B"]'));
    assert.ok(values(root,edgeAttr).includes('["B","C"]'));
    const scripts = root.getElementsByTagName('script');
    assert.equal(scripts.length,1);
    assert.equal(scripts[0].hasAttribute('href'),false);
    assert.match(scripts[0].textContent,/aria-pressed/);
    assert.match(scripts[0].textContent,/event\.key === 'Escape'/);
  }
});

test('preserves measured layout, every drawn path and exact raster bytes', async () => {
  for (const renderer of rendererNames) {
    const ordinary = await render(model({seed:19}),{renderer});
    const focus = await render(model({seed:19,exportOptions:flags}),{renderer});
    const strokes = svg=>Array.from(read(svg).getElementsByTagName('path')).map(p=>p.getAttribute('d'));
    assert.deepEqual(focus.layout,ordinary.layout);
    assert.deepEqual(focus.document,ordinary.document);
    assert.deepEqual(strokes(focus.svg),strokes(ordinary.svg));
    assert.deepEqual(svgToPng(focus.svg),svgToPng(ordinary.svg));
  }
});

test('records projected containment separately from graph neighborhoods', async () => {
  const source = uml(command,'package Dispatch {','  class Desk','  class Counter','}','class Depot','Desk --> Depot');
  const root = read(await renderSvg(source));
  const space = groups(root,nodeAttr).find(node=>node.getAttribute(nodeAttr)==='Dispatch');
  const desk = groups(root,nodeAttr).find(node=>node.getAttribute(nodeAttr)==='Desk');
  assert.ok(space);
  assert.equal(desk.getAttribute('data-svg-focus-parent'),'Dispatch');
  assert.ok(values(root,edgeAttr).includes('["Desk","Depot"]'));
  assert.equal(values(root,edgeAttr).includes('["Dispatch","Desk"]'),false);
});

test('uses node identities for port edges and passive port adornments', async () => {
  const input = {version:1,type:'composite-structure',exportOptions:flags,nodes:[
    {id:'Left',kind:'part',ports:[{id:'bus',side:'east'}]},
    {id:'Right',kind:'part',ports:[{id:'bus',side:'west'}]},
  ],edges:[{kind:'connector',from:'Left.bus',to:'Right.bus'}]};
  const root = read(await renderSvg(input));
  assert.ok(values(root,edgeAttr).includes('["Left","Right"]'));
  assert.deepEqual(values(root,contextAttr),['["Left"]','["Right"]']);
  assert.deepEqual(values(root,nodeAttr),['Left','Right']);
});

test('keeps the association class binding and a relationship label in the edge focus', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/association-class.json', import.meta.url),'utf8'));
  input.exportOptions = flags;
  const root = read(await renderSvg(input));
  const relation = input.edges.find(edge=>edge.associationClass);
  const expected = [relation.from,relation.to,relation.associationClass];
  assert.ok(groups(root,edgeAttr).filter(row=>expected.every(id=>JSON.parse(row.getAttribute(edgeAttr)).includes(id))).length>=2);
});

test('uses active roles on the outer and inner parts of a physical SVG tile', async () => {
  const input = model({exportOptions:{...flags,pages:{columns:2,rows:1}}});
  const pages = await renderPages(input);
  assert.equal(pages.length,2);
  for (const page of pages) {
    const root = read(page.svg);
    const nested = root.getElementsByTagName('svg')[0];
    assert.equal(root.getAttribute('role'),'group');
    assert.equal(nested.getAttribute('role'),'group');
    assert.equal(nested.getAttribute('data-inkstick-interactive'),'class');
    assert.equal(nested.getElementsByTagName('script').length,1);
  }
});

test('retains authored alternatives and enabled metadata across export', async () => {
  const input = model({exportOptions:{svg:{interactive:true,title:'Reachable desk',description:'Immediate relationships'}}});
  const picture = await renderSvg(input,{metadata:true});
  assert.equal(read(picture).getElementsByTagName('title')[0].textContent,'Reachable desk');
  assert.equal(extractDiagramMetadata(picture).model.exportOptions.svg.interactive,true);
});

test('applies case-insensitive source pragmas at the value location', () => {
  const result = compile(uml('  !PRAGMA SVGInteractive TRUE','class A'),{sourceName:'focus.ink'});
  assert.equal(result.input.exportOptions.svg.interactive,true);
  assert.deepEqual(result.sourceMap[path],{file:'focus.ink',line:2,column:26});
});

test('the last pragma controls the result, preserving fallback warnings', () => {
  const result = compile(rows(command,'!pragma svgInteractive "true"','!pragma svgInteractive true extra','class Desk'));
  assert.equal(result.input.exportOptions.svg.interactive,false);
  assert.equal(result.sourceMap[path].line,3);
  assert.deepEqual(result.diagnostics.map(diagnostic=>[diagnostic.code,diagnostic.location.column]),
    [['text-style-noop',24],['text-style-noop',24]]);
});

test('warns on an empty pragma and locates it after its name', () => {
  const result = compile(rows('!pragma svgInteractive','class Desk'));
  assert.equal(result.input.exportOptions.svg.interactive,false);
  assert.deepEqual(result.sourceMap[path],{line:1,column:23});
  assert.match(result.diagnostics[0].message,/native false fallback/);
});

test('keeps literal classifier and inline title text and locates multiline metadata pragmas', () => {
  const result = compile(rows('title ' + command,'class Desk {',command,'}'));
  assert.equal(result.input.exportOptions,undefined);
  assert.equal(result.input.title,command);
  assert.deepEqual(result.input.nodes[0].attributes,[command]);
  for (const role of ['title','header','footer','caption','legend']) {
    const bad = compileText(uml(role,'  '+command,'end '+role,'class Desk'),{sourceName:'literal.ink'});
    assert.equal(bad.ok,false);
    assert.equal(bad.diagnostics[0].code,'text-unsupported');
    assert.deepEqual(bad.diagnostics[0].location,{file:'literal.ink',line:3,column:3});
    assert.deepEqual(bad.diagnostics[0].endLocation,{file:'literal.ink',line:3,column:10});
  }
});

test('keeps the physical source origin through an asynchronous include', async () => {
  const include = createMemoryIncludeResolver({'interactive.ink':command});
  const result = await compileTextAsync(uml('!include interactive.ink','class Desk'),{
    sourceName:'main.ink',include:async request=>include(request),
  });
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.equal(result.input.exportOptions.svg.interactive,true);
  assert.deepEqual(result.sourceMap[path],{file:'interactive.ink',line:1,column:24,
    expansionTrace:[{file:'main.ink',line:2,column:1}]});
});

test('isolates structural graph pages and admits the common Timing model flag', async () => {
  const packet = compileDocumentSet(uml(command,'class Desk','newpage','class Depot'));
  assert.ok(packet.ok,JSON.stringify(packet.diagnostics));
  assert.deepEqual(packet.input.documents.map(row=>row.diagram.exportOptions?.svg?.interactive),[true,undefined]);
  const timing = parseText(uml(command,'robust A','@0','A is ready','@2'));
  assert.equal(timing.exportOptions.svg.interactive,true);
  assert.equal(read(await renderSvg(timing)).getElementsByTagName('script').length,0);
});

test('runs the documented graph example with opt-in hover and keyboard controls', async () => {
  const source = await readFile(new URL('../examples/svg-graph-focus.ink',import.meta.url),'utf8');
  for (const renderer of rendererNames) {
    const root = read(await renderSvg(source,{renderer}));
    assert.equal(root.getAttribute('data-inkstick-hover'),'#8358a6');
    assert.ok(values(root,nodeAttr).includes('Dispatch'));
    assert.ok(values(root,nodeAttr).includes('Rack'));
    assert.equal(root.getElementsByTagName('script').length,1);
  }
});
