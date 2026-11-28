import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileText, createArchiveLibrary, createMemoryIncludeResolver, createMemoryLibraryResolver,
  parseText, preprocessText, preprocessTextAsync,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const archive = members => zipRecords(Object.entries(members).map(([name, source]) => ({ name, source }))).bytes;
const library = createMemoryLibraryResolver({
  'first.zip': archive({
    'module.ink': 'class First',
    'kits/main.ink': 'class Main\n!include sibling.ink\nMain -- Sibling',
    'kits/sibling.ink': 'class Sibling',
    'records.json': '{"value":"draft","value":"ready","id":90071992547409937}',
    'bad.ink': "class Good\n!include \\\n  missing.ink",
    'cycle.ink': '!include cycle.ink',
    'wrapped.ink': '@startuml red\nclass Red\n@enduml\n@startuml blue\nclass Blue\n@enduml',
    'parts.ink': '!startsub red\nclass Red\n!endsub\n!startsub blue\nclass Blue\n!endsub',
  }),
  'second.jar': archive({ 'module.ink': 'class Second', 'sibling.ink': 'class OtherSibling' }),
  'with space.zip': archive({ 'module.ink': 'class Spaced' }),
  'broken.zip': Buffer.from('incomplete'),
});
const source = '!import first.zip\n!include module.ink';

test('executes the same ordered library request in synchronous and asynchronous authoring', async () => {
  const syncRequests = [];
  const asyncRequests = [];
  const sourceName = 'modules/dispatch.ink';
  const sync = preprocessText(source, { sourceName, library: request => {
    syncRequests.push(request);
    return library(request);
  } });
  const asyncResult = await preprocessTextAsync(source, { sourceName, library: async request => {
    asyncRequests.push(request);
    return library(request);
  } });
  assert.deepEqual(sync, asyncResult);
  assert.deepEqual(syncRequests, asyncRequests);
  assert.deepEqual(syncRequests, [{
    kind: 'library', target: 'first.zip', from: sourceName, location: { file: sourceName, line: 1, column: 1 },
  }]);
  assert.equal(sync.value.source, 'class First');
  assert.equal(sync.value.lines[0].location.file, 'archive:///first.zip/module.ink');
});

test('uses explicit modules first at the root and the containing archive first inside a member', () => {
  const include = createMemoryIncludeResolver({
    'module.ink': 'class Explicit',
    'sibling.ink': 'class ExplicitSibling',
  });
  const output = preprocessText(`!import second.jar\n!import first.zip\n!include module.ink\n!include kits/main.ink`, { library, include });
  assert.equal(output.value.source, 'class Explicit\nclass Main\nclass Sibling\nMain -- Sibling');
  assert.equal(preprocessText('!import second.jar\n!import first.zip\n!include module.ink', { library }).value.source, 'class Second');
  assert.equal(preprocessText('!import first.zip\n!import second.jar\n!include module.ink', { library }).value.source, 'class First');
});

test('imports variable paths in selected control flow and emits no text on import', () => {
  const seen = [];
  const program = [
    '!if 0', '!import skipped.zip', '!endif',
    '!foreach $bundle in ["first.zip","second.jar"]', '!import $bundle', '!endfor',
    '!log loaded', '!include module.ink',
  ].join('\n');
  const outcome = preprocessText(program, { library: request => { seen.push(request.target); return library(request); } });
  assert.equal(outcome.value.source, 'class First');
  assert.deepEqual(outcome.value.logs.map(log => log.text), ['loaded']);
  assert.deepEqual(seen, ['first.zip', 'second.jar']);
});

test('reports missing resolvers, missing archives and malformed syntax at the source row', () => {
  const base = { sourceName: 'draft.ink' };
  const unsupported = compileText('!import first.zip\nclass Entry', base);
  assert.equal(unsupported.diagnostics[0].code, 'text-unsupported');
  assert.match(unsupported.diagnostics[0].hint, /library/);
  const errors = [
    ['!import unknown.zip', /Imported archive unknown.zip was not found/],
    ['!import', /Missing or malformed argument for !import/],
    ['!import "first.zip', /Unclosed archive path/],
    ['!import "first.zip" tail', /Unexpected text after the archive path/],
    ['!import ""', /Missing archive path/],
  ];
  for (const [text, message] of errors) {
    const result = preprocessText(`!log started\n  ${text}`, { ...base, library });
    const error = result.diagnostics[0];
    assert.equal(error.code, 'text-syntax');
    assert.deepEqual(error.location, { file: 'draft.ink', line: 2, column: 3 });
    assert.match(error.message, message);
    assert.deepEqual(result.logs.map(log => log.text), ['started']);
  }
});

test('keeps archive indexing lazy and classifies unsupported formats separately', () => {
  assert.equal(preprocessText('!import broken.zip\nclass Intact', { library }).value.source, 'class Intact');
  const failed = preprocessText('!import broken.zip\n!include module.ink', { library, sourceName: 'root.ink' });
  assert.equal(failed.diagnostics[0].code, 'text-syntax');
  assert.match(failed.diagnostics[0].message, /no complete ZIP end record/);
  assert.equal(failed.diagnostics[0].location.line, 2);
  const data = zipRecords([{ name: 'module.ink', method: 12 }]).bytes;
  const unsupported = preprocessText(source, { library: () => createArchiveLibrary(data, { id: 'other.zip' }) });
  assert.equal(unsupported.diagnostics[0].code, 'text-unsupported');
  assert.match(unsupported.diagnostics[0].message, /compression method 12/);
});

test('applies documented quoted paths and preserves archive member selectors in both policies', () => {
  const quoted = '!import "with space.zip"\n!include module.ink';
  assert.equal(preprocessText(quoted, { library }).value.source, 'class Spaced');
  assert.equal(preprocessText(quoted, { library, includeBehavior: 'plantuml-1.2026.8' }).ok, false);
  for (const includeBehavior of ['documented', 'plantuml-1.2026.8']) {
    for (const statement of ['!include wrapped.ink!blue', '!include wrapped.ink!1', '!includesub parts.ink!blue']) {
      const result = preprocessText(`!import first.zip\n${statement}`, { library, includeBehavior });
      assert.equal(result.value.source, 'class Blue');
      assert.deepEqual(result.value.diagnostics, []);
    }
  }
});

test('reuses archive resolution for existence and ordered JSON without losing exact numerals', () => {
  const program = [
    '!import first.zip',
    '!if %file_exists("records.json") && %not(%file_exists("absent.json"))',
    '!$data = %load_json("records.json")',
    'class Desk',
    'json Record $data',
    'Desk -- Record : $data.value',
    '!endif',
  ].join('\n');
  const receipt = preprocessText(program, { library });
  assert.match(receipt.value.source, /"value":"draft","value":"ready","id":90071992547409937/);
  const diagram = parseText(program, { library });
  assert.equal(diagram.edges[0].label, 'ready');
});

test('retains physical continuation locations and nested include traces inside a library', () => {
  const compiled = compileText('!import first.zip\n!include bad.ink', { library, sourceName: 'root.ink' });
  assert.equal(compiled.ok, false);
  const error = compiled.diagnostics[0];
  assert.deepEqual(error.location, { file: 'archive:///first.zip/bad.ink', line: 2, column: 1 });
  assert.equal(error.sourceLine, '!include \\');
  assert.deepEqual(error.expansionTrace, [{ file: 'root.ink', line: 2, column: 1 }]);
  assert.match(error.message, /missing.ink/);
});

test('adds duplicate library identities once while allowing the resolver to see each import', () => {
  const original = library({ target: 'first.zip', location: { line: 1, column: 1 } });
  let imports = 0;
  let reads = 0;
  const options = { library: () => {
    imports++;
    return { ...original, include(request) { reads++; return original.include(request); } };
  } };
  const result = preprocessText('!import first.zip\n!import alias.zip\n!include module.ink', options);
  assert.equal(result.value.source, 'class First');
  assert.equal(imports, 2);
  assert.equal(reads, 1);
});

test('resets imported libraries between separate synchronous and concurrent asynchronous roots', async () => {
  const [loaded, fresh] = await Promise.all([
    preprocessTextAsync(source, { library }),
    preprocessTextAsync('!include module.ink', { library }),
  ]);
  assert.equal(loaded.ok, true);
  assert.equal(fresh.diagnostics[0].code, 'text-unsupported');
  assert.equal(preprocessText('!include module.ink', { library }).ok, false);
});

test('applies per-root imported library count, declared bytes and recursion limits', () => {
  const imports = Array.from({ length: 65 }, (_, index) => `!import lib-${index}.jar`).join('\n');
  const base = request => ({ id: request.target, include: () => undefined });
  const count = preprocessText(imports, { library: base });
  assert.equal(count.diagnostics[0].code, 'text-unsupported');
  assert.match(count.diagnostics[0].message, /64 archives/);
  assert.equal(count.diagnostics[0].location.line, 65);
  const byteSize = preprocessText(imports, { library: request => ({ ...base(request), bytes: 16_000_000 }) });
  assert.equal(byteSize.diagnostics[0].code, 'text-unsupported');
  assert.equal(byteSize.diagnostics[0].location.line, 5);
  const cycle = preprocessText('!import first.zip\n!include cycle.ink', { library, limits: { callDepth: 4 } });
  assert.equal(cycle.diagnostics[0].code, 'text-unsupported');
  assert.match(cycle.diagnostics[0].message, /depth/);
});

test('validates custom library contracts and accepts thenables in the async entry point', async () => {
  const invalid = preprocessText(source, { library: () => ({ id: 'wrong', bytes: -1, include: () => undefined }) });
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.match(invalid.diagnostics[0].message, /returned an invalid library/);
  const sync = preprocessText(source, { library: async () => { throw new Error('async failure'); } });
  assert.equal(sync.diagnostics[0].code, 'text-unsupported');
  assert.match(sync.diagnostics[0].hint, /Async/);
  const asyncResult = await preprocessTextAsync(source, { library: request => ({
    then: resolve => resolve(library(request)),
  }) });
  assert.equal(asyncResult.value.source, 'class First');
});
