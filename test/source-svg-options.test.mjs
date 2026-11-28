import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver, extractDiagramMetadata,
  parseText, preprocessText, rendererNames, renderSvg, validate,
} from '../dist/index.js';

const rows = (...parts) => parts.join('\n');
const view = (...body) => rows('@startuml', ...body, '@enduml');
const compile = (source, options) => {
  const result = compileText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};
const packet = (source, options) => {
  const result = compileDocumentSet(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};

test('recognizes SVG options as source input without an explicit SDK resolver', () => {
  const source = rows('!option svgTitle "Metadata heading"', "!option svgDesc 'Metadata summary'", 'title Visible heading', 'class Desk');
  const result = compile(source);
  assert.deepEqual(result.input.exportOptions.svg, { title:'Metadata heading', description:'Metadata summary' });
  assert.equal(result.input.title, 'Visible heading');
  assert.equal(result.preprocessed.source, 'title Visible heading\nclass Desk');
  assert.deepEqual(result.preprocessed.svgOptionDirectives.map(row=>row.raw), source.split('\n').slice(0, 2));
});

test('uses the last bare token and the last declaration of each field', () => {
  const source = view('!option svgTitle first title', '!OPTION SVGTitle final token', '!Option SVGDesc many bare words', 'class Desk');
  const result = compile(source, { sourceName:'source.ink' });
  assert.deepEqual(result.input.exportOptions.svg, { title:'token', description:'words' });
  assert.deepEqual(result.sourceMap['exportOptions.svg.title'], { file:'source.ink', line:3, column:24 });
});

test('preserves empty quoted values and escaped delimiters', () => {
  const source = view('!option svgTitle "A \\"quoted\\" label"', "!option svgDesc ''", 'A -> B : Ready');
  const result = compile(source);
  assert.deepEqual(result.input.exportOptions.svg, { title:'A "quoted" label', description:'' });
  assert.equal(result.sourceMap['exportOptions.svg.title'].column, 18);
});

test('keeps actual export sizing fields while adding source accessibility', () => {
  const result = compile(view('scale 2', 'skinparam dpi 192', '!option svgDesc "Prepared"', 'class Desk'));
  assert.deepEqual(result.input.exportOptions, { scale:2, dpi:192, svg:{description:'Prepared'} });
});

test('consumes an SVG option inside a multiline title without adding a display row', () => {
  const result = compile(view('title', 'Visible line', '!option svgDesc "Panel label"', 'Next line', 'end title', 'class Desk'));
  assert.equal(result.input.title, 'Visible line\nNext line');
  assert.deepEqual(result.input.exportOptions.svg, { description:'Panel label' });
  assert.equal(result.preprocessed.svgOptionDirectives[0].location.line, 4);
});

test('preserves ordered side effects and physical frames through a procedure', () => {
  const source = view('!procedure $set($value)', '  !option svgTitle "$value"', '!endprocedure',
    '$set("Earlier")', '$set("Selected")', 'class Desk');
  const result = compile(source, { sourceName:'source.ink' });
  assert.equal(result.input.exportOptions.svg.title, 'Selected');
  assert.deepEqual(result.preprocessed.svgOptionDirectives.map(row=>row.raw.trim()), [
    '!option svgTitle "Earlier"', '!option svgTitle "Selected"',
  ]);
  assert.deepEqual(result.sourceMap['exportOptions.svg.title'], {
    file:'source.ink', line:3, column:20, expansionTrace:[{file:'source.ink',line:6,column:1}],
  });
});

test('applies side effects inside a return function without treating them as emitted diagram rows', () => {
  const source = view('!function $label()', '!option svgTitle "Function description"', '!return "Ready"', '!endfunction', 'A -> B : $label()');
  const parsed = parseText(source);
  assert.equal(parsed.events[0].label, 'Ready');
  assert.equal(parsed.exportOptions.svg.title, 'Function description');
});

test('skips option declarations in inactive branches and preserves whitespace origins', () => {
  const result = compile(view('!if 0', '!option svgTitle "Hidden"', '!else', '\u00a0!option svgTitle "Visible"', '!endif', 'class Desk'));
  assert.equal(result.input.exportOptions.svg.title, 'Visible');
  assert.equal(result.sourceMap['exportOptions.svg.title'].column, 19);
  assert.equal(result.preprocessed.svgOptionDirectives.length, 1);
});

test('reports missing values and unclosed quotes at physical source tokens', () => {
  for (const [line, pattern] of [['!option svgTitle', /needs a value/], ['!option svgDesc "Unclosed', /Unclosed SVG option value/]]) {
    const result = compileText(view(line, 'class Desk'), { sourceName:'bad.ink' });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, pattern);
    assert.equal(result.diagnostics[0].sourceLine, line);
    assert.equal(result.diagnostics[0].location.line, 2);
  }
});

test('locates an unclosed value in an asynchronously resolved module', async () => {
  const include = createMemoryIncludeResolver({ 'module.ink':'  !option svgDesc "Broken' });
  const result = await compileTextAsync(view('!include module.ink', 'class Desk'), {
    sourceName:'diagram.ink', include:async request=>include(request),
  });
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.sourceLine, '  !option svgDesc "Broken');
  assert.deepEqual(diagnostic.location, {
    file:'module.ink', line:1, column:19, expansionTrace:[{file:'diagram.ink',line:2,column:1}],
  });
});

test('honors ordered configuration snapshots and retains the existing schema boundary', () => {
  const result = compile('class Desk', { configurations:[{id:'setup.cfg',source:'!option svgDesc "From configuration"'}] });
  assert.equal(result.input.exportOptions.svg.description, 'From configuration');
  assert.equal(result.sourceMap['exportOptions.svg.description'].file, 'setup.cfg');
  const invalid = validate(rows('!option svgTitle "' + 'x'.repeat(8001) + '"', 'class Desk'));
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].path, 'exportOptions.svg.title');
});

test('charges all option effects to the same bounded preprocessing program', () => {
  const result = preprocessText(view('!while true', '!option svgTitle "Repeat"', '!endwhile', 'class Desk'), { limits:{steps:20} });
  assert.equal(result.ok, false);
  assert.match(result.diagnostics[0].message, /budget/);
  assert.ok(result.partial.svgOptionDirectives.length > 0);
  assert.doesNotMatch(result.partial.source, /svgTitle/);
});

test('warns on definition receipt options and keeps them out of later imports', () => {
  const source = rows('@startdef(id=RULE)', '!option svgTitle "Hidden receipt option"', 'class Desk', '@enddef', view('!includedef RULE'));
  const result = packet(source);
  assert.equal(result.diagnostics[0].code, 'text-definition-option-noop');
  assert.equal(result.input.documents[1].diagram.exportOptions, undefined);
  assert.equal(result.preprocessed[0].svgOptionDirectives.length, 1);
});

test('executes a literal SVG option emitted in a prepared definition at import time', () => {
  const source = rows('@startdef(id=RULE)', '!define Label(v) !option svgTitle v', 'Label(Prepared)', 'class Desk', '@enddef', view('!includedef RULE'));
  const result = packet(source);
  assert.equal(result.input.documents[1].diagram.exportOptions.svg.title, 'Prepared');
  assert.equal(result.preprocessed[0].svgOptionDirectives, undefined);
});

test('shares envelope options across structural pages and isolates later envelopes', () => {
  const source = rows(view('!option svgTitle "Parts"','class First','newpage','class Second'),
    view('!option svgTitle "Later"','A -> B : Ready'));
  const result = packet(source);
  assert.deepEqual(result.input.documents.map(row=>row.diagram.exportOptions.svg.title), ['Parts','Parts','Later']);
  assert.equal(result.sourceMap['documents.1.diagram.exportOptions.svg.title'].line, 2);
});

test('renders the runnable source alternatives and preserves the visible heading in both styles', async () => {
  const source = await readFile(new URL('../examples/svg-accessibility.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const picture = await renderSvg(source, { renderer, metadata:true });
    const root = new DOMParser().parseFromString(picture, 'image/svg+xml').documentElement;
    assert.equal(root.getElementsByTagName('title')[0].textContent, 'Dispatch desk and receipt');
    assert.equal(extractDiagramMetadata(picture).model.title, 'Dispatch workflow');
  }
});
