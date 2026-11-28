import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver, diagram,
  parseText, rendererNames, renderSvg, validate,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const view = (...body) => rows('@startuml', ...body, '@enduml');
const compile = (source, options) => {
  const result = compileText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};

test('lowers adjacent markers to an intentional empty Sequence model', () => {
  const result = compile(view());
  assert.deepEqual(result.input, { version: 1, type: 'sequence', emptyView: true, participants: [], events: [] });
  assert.deepEqual(result.sourceMap.emptyView, { line: 1, column: 1 });
});

test('locates retained blank and whitespace-only rows as source syntax', () => {
  for (const body of ['', '  \t']) {
    const result = compileText(view(body), { sourceName: 'empty.ink' });
    assert.equal(result.ok, false);
    const diagnostic = result.diagnostics[0];
    assert.equal(diagnostic.code, 'text-syntax');
    assert.equal(diagnostic.message, 'An empty UML envelope contains retained blank body rows.');
    assert.deepEqual(diagnostic.location, { line: 2, column: 1, file: 'empty.ink' });
    assert.equal(diagnostic.sourceLine, body);
  }
});

test('anchors an embedded CRLF source to the physical opening row', () => {
  const source = ['function host() {', '  // @startuml', '  // @enduml', '}'].join('\r\n');
  const result = compile(source, { sourceName: 'host.ts' });
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, { line: 2, column: 1, file: 'host.ts' });
});

test('consumes a whole-line comment without manufacturing a retained row', () => {
  const source = view("' Only a comment");
  assert.equal(compile(source).input.emptyView, true);
  assert.equal(compile(source, {}).input.emptyView, true);
  const bad = compileText(view("' Only a comment", ''));
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].code, 'text-syntax');
});

test('supports comment-only physical block syntax with no SDK options', () => {
  const result = compile(view("/' A note", 'that spans rows', "'/"));
  assert.equal(result.input.emptyView, true);
  assert.equal(result.preprocessed.source, view());
});

test('preserves logs when ordinary preprocessing consumes every body row', () => {
  const result = compile(view('!log Ready', '!$configured = 1'));
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.preprocessed.logs.map(row => row.text), ['Ready']);
});

test('omits a false branch while preserving the closed empty envelope', () => {
  const result = compile(view('!if 0', 'A -> B : Skipped', '!endif'));
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.input.events, []);
});

test('retains the authored edition and still delegates edition validation', () => {
  const supported = parseText(view('uml 2.4.1'));
  assert.equal(supported.umlVersion, '2.4.1');
  assert.equal(supported.emptyView, true);
  const unsupported = validate(view('uml 99.9'));
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.diagnostics[0].location.line, 2);
  assert.equal(compileText(view('uml 2.4.1', '')).ok, false);
});

test('leaves ordinary document headings and intentional empty views distinct', () => {
  const result = parseText(view('title Dispatch', ''));
  assert.equal(result.title, 'Dispatch');
  assert.equal(result.emptyView, undefined);
  assert.equal(validate('').ok, false);
  assert.equal(compile(' ').input.emptyView, undefined);
});

test('keeps empty definition imports in the correct packet document', () => {
  const source = rows('@startdef(id=EMPTY)', '!$prepared = 1', '@enddef', view('!includedef EMPTY'));
  const result = compileDocumentSet(source, { sourceName: 'packet.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents[1].diagram.emptyView, true);
  assert.deepEqual(result.sourceMap['documents.1.diagram.emptyView'], { line: 4, column: 1, file: 'packet.ink' });
  assert.equal(result.input.documents[0].diagram.emptyView, undefined);
});

test('keeps an unresolved definition warning on an otherwise valid empty view', () => {
  const result = compile(view('!includedef NEXT'));
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.diagnostics.map(row => row.code), ['text-definition-noop']);
});

test('preserves a consumed asynchronous resource and its physical log', async () => {
  const include = createMemoryIncludeResolver({ 'north.ink': '!log Module ready' });
  const result = await compileTextAsync(view('!include north.ink'), { include: async request => include(request) });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.emptyView, true);
  assert.equal(result.preprocessed.logs[0].location.file, 'north.ink');
});

test('preserves a populated Sequence with leading and trailing body blanks', () => {
  const result = parseText(view('', 'A -> B : Ready', ''));
  assert.equal(result.emptyView, undefined);
  assert.equal(result.events[0].label, 'Ready');
});

test('renders identical SVG from source and an explicit JavaScript empty view in both styles', async () => {
  const canonical = diagram('sequence', { emptyView: true }).build();
  for (const renderer of rendererNames) {
    const svg = await renderSvg(view(), { renderer });
    assert.match(svg, /<svg\b/);
    assert.equal(svg, await renderSvg(canonical, { renderer }));
  }
});
