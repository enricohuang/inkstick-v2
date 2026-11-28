import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver, extractDiagramMetadata,
  renderSvg, rendererNames } from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const uml = (...lines) => rows('@startuml',...lines,'@enduml');
const path = 'exportOptions.svg.textWidths';
const command = (args) => `!pragma svgSize${args ? ' ' + args : ''}`;
const classView = (args) => rows(command(args),'class Desk');
const widths = result => result.input.exportOptions?.svg?.textWidths;

function compile(source,options) {
  const result = compileText(source,options);
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  return result;
}

test('lowers the public uppercase Unicode escape and tracks target and sample columns', () => {
  const result = compile(uml(command('<U+03A9> XX'),'class Desk'),{sourceName:'widths.ink'});
  assert.deepEqual(widths(result),{'Ω':'XX'});
  assert.deepEqual(result.sourceMap[path],{file:'widths.ink',line:2,column:17});
  assert.deepEqual(result.sourceMap[path+'.Ω'],{file:'widths.ink',line:2,column:26});
});

test('accumulates case-sensitive targets and updates only the repeated target', () => {
  const result = compile(rows(command('M I'),command('m XX'),'!PRAGMA SVGSIZE <U+004D> III','class Desk'));
  assert.deepEqual(widths(result),{M:'III',m:'XX'});
  assert.equal(result.sourceMap[path+'.M'].line,3);
  assert.equal(result.sourceMap[path+'.m'].line,2);
});

test('preserves literal strings, supplementary code points and hexadecimal case', () => {
  const result = compile(rows(command('AB III'),command('<U+1f600> IV'),command('Ω X'),'class Desk'));
  assert.deepEqual(widths(result),{AB:'III','😀':'IV','Ω':'X'});
});

test('keeps lowercase escape spelling, and quotes in targets and samples, literal', () => {
  const result = compile(rows(command('<u+03A9> XX'),command('"M" "III"'),'class Desk'));
  assert.deepEqual(widths(result),{'<u+03A9>':'XX','"M"':'"III"'});
});

test('reports a missing argument list with a physical location and repair hint', () => {
  const result = compileText(uml(command(),'class Desk'),{sourceName:'diagram.ink'});
  assert.equal(result.ok,false);
  const failure = result.diagnostics.at(-1);
  assert.equal(failure.code,'text-syntax');
  assert.deepEqual(failure.location,{file:'diagram.ink',line:2,column:16});
  assert.match(failure.hint,/<U\+03A9> XX/);
});

test('warns with no width table for missing or tab-separated samples', () => {
  for (const args of ['M','M\tX']) {
    const result = compile(classView(args));
    assert.equal(widths(result),undefined);
    assert.equal(result.diagnostics[0].code,'text-style-noop');
    assert.match(result.diagnostics[0].message,/without a space-separated sample/);
    assert.deepEqual(result.diagnostics[0].location,{line:1,column:17});
  }
});

test('uses only the first sample word and locates the first surplus token', () => {
  const result = compile(classView('M  I trailing word'));
  assert.deepEqual(widths(result),{M:'I'});
  assert.deepEqual(result.sourceMap[path+'.M'],{line:1,column:20});
  assert.deepEqual(result.diagnostics[0].location,{line:1,column:22});
  assert.deepEqual(result.diagnostics[0].endLocation,{line:1,column:30});
});

test('warns on malformed, surrogate and nonprinting Unicode escape targets', () => {
  for (const code of ['<U+badz>','<U+110000>','<U+D800>','<U+FFFF>','<U+0>']) {
    const result = compile(classView(code+' I'));
    assert.equal(widths(result),undefined);
    assert.equal(result.diagnostics[0].code,'text-style-noop');
    assert.match(result.diagnostics[0].message,/glyph-width effect/);
  }
});

test('rejects controls and oversize printable samples at the target', () => {
  for (const sample of ['X\tY','z'.repeat(513)]) {
    const result = compileText(classView('M '+sample));
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].code,'text-unsupported');
    assert.equal(result.diagnostics[0].location.column,17);
  }
});

test('bounds distinct source targets and permits an update at the bound', () => {
  const base = Array.from({length:512},(_,index)=>command('T'+index+' I'));
  const result = compile(rows(...base,command('T511 XXX'),'class Desk'));
  assert.equal(Object.keys(widths(result)).length,512);
  assert.equal(widths(result).T511,'XXX');
  const extra = compileText(rows(...base,command('T512 I'),'class Desk'));
  assert.equal(extra.ok,false);
  assert.equal(extra.diagnostics[0].location.line,513);
});

test('keeps pragma-shaped lines in classifier and multiline metadata displays', () => {
  const literal = command('<U+03A9> XX');
  const result = compile(uml('title',literal,'end title','class Desk {',literal,'}'));
  assert.equal(result.input.exportOptions,undefined);
  assert.equal(result.input.title,literal);
  assert.deepEqual(result.input.nodes[0].attributes,[literal]);
});

test('keeps a pragma literal within a Sequence reference body', () => {
  const literal = command('M I');
  const result = compile(uml('Desk -> Rack : Retrieve','ref over Desk, Rack',literal,'end ref'));
  assert.equal(widths(result),undefined);
  assert.equal(result.input.events.at(-1).label,literal);
});

test('admits the common width table in Activity and Timing source before the family body', () => {
  for (const [type,body] of [['activity',['start',':Collect M;','stop']],['timing',['robust Signal','@0','Signal is Ready','@2']]]) {
    const result = compile(rows(command('M I'),...body));
    assert.equal(result.input.type,type);
    assert.deepEqual(widths(result),{M:'I'});
  }
});

test('preserves physical module origins and the expansion trace for width samples', async () => {
  const include = createMemoryIncludeResolver({'settings.ink':'  '+command('M I')});
  const result = await compileTextAsync(uml('!include settings.ink','class Desk'),{
    sourceName:'diagram.ink',include:async request=>include(request),
  });
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.deepEqual(widths(result),{M:'I'});
  assert.deepEqual(result.sourceMap[path+'.M'],{file:'settings.ink',line:1,column:21,
    expansionTrace:[{file:'diagram.ink',line:2,column:1}]});
});

test('applies physical configuration rows before the diagram declaration', () => {
  const result = compile(rows(command('M III'),'class Desk'),{sourceName:'diagram.ink',
    configurations:[{id:'setup.cfg',source:rows(command('M I'),command('Ω XX'))}]});
  assert.deepEqual(widths(result),{M:'III','Ω':'XX'});
  assert.equal(result.sourceMap[path+'.M'].file,'diagram.ink');
  assert.equal(result.sourceMap[path+'.Ω'].file,'setup.cfg');
});

test('keeps independent structural pages and envelopes on their own tables', () => {
  const packet = compileDocumentSet(rows(uml(command('M I'),'class Desk','newpage',command('Ω XX'),'class Locker'),uml('class Depot')));
  assert.ok(packet.ok,JSON.stringify(packet.diagnostics));
  assert.deepEqual(packet.input.documents.map(row=>row.diagram.exportOptions?.svg?.textWidths),[{M:'I'},{'Ω':'XX'},undefined]);
});

test('merges width samples with the other SVG settings in the canonical model', () => {
  const result = compile(uml(command('M I'),'!option svgTitle "Display"','!pragma svgInteractive true',
    'skinparam svgDimensionStyle false','skinparam pathHoverColor green','scale 2','class Desk'));
  assert.deepEqual(result.input.exportOptions,{scale:2,svg:{textWidths:{M:'I'},title:'Display',
    interactive:true,dimensionStyle:false,hoverColor:'#008000'}});
});

test('renders the authored width example in both styles and round trips its original text', async () => {
  const source = await readFile(new URL('../examples/svg-text-widths.ink',import.meta.url),'utf8');
  for (const renderer of rendererNames) {
    const svg = await renderSvg(source,{renderer,metadata:true});
    const root = new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
    const tokens = Array.from(root.getElementsByTagName('text')).filter(row=>row.getAttribute('transform')?.includes(' scale('));
    assert.ok(tokens.some(row=>row.textContent==='Ω'));
    assert.ok(tokens.some(row=>row.textContent==='AB'));
    const record = extractDiagramMetadata(svg);
    assert.deepEqual(record.model.exportOptions.svg.textWidths,{'Ω':'XX',M:'I',AB:'IV'});
    assert.equal(record.source,source);
  }
});
