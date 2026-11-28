import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileText, createMemoryIncludeResolver, createMemoryLibraryResolver, parseText,
  preprocessText, preprocessTextAsync,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const rows = (...lines) => lines.join('\n');
const record = (id, text, file = `${id}.ink`, resources = true) => ({
  id,
  body: text.split('\n').map((raw, line) => ({ raw, location: { line: line + 1, column: 1, file } })),
  ...(resources && { sources: { [file]: text } }),
});
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
};

test('imports explicit SDK definitions with the caller value and per-character case differences', () => {
  const definitions = [record('İnbox', 'A -> B : $word'), record('Straße', 'A -> B : Straße')];
  const source = rows('!$word="accepted"', '!includedef inbox', '!includedef STRAẞE', '!includedef STRASSE');
  const result = expand(source, { definitions });
  assert.equal(result.source, 'A -> B : accepted\nA -> B : Straße');
  assert.equal(result.diagnostics[0].code, 'text-definition-noop');
  assert.match(result.diagnostics[0].message, /STRASSE/);
});

test('inherits caller values and prevents explicit global writes from leaking out', () => {
  const definitions = [record('BOARD', rows('A -> B : $value', '!global $value="inside"', 'B -> A : $value'))];
  const source = rows('!$value="outside"', '!includedef BOARD', 'A -> B : $value');
  assert.equal(expand(source, { definitions }).source, 'A -> B : outside\nB -> A : inside\nA -> B : outside');
});

test('inherits callables but isolates definition-side removal and replacement', () => {
  const definitions = [record('ROUTE', rows(
    'A -> B : $phase()', '!undef $phase', '!function $phase() !return "local"', 'A -> B : $phase()',
  ))];
  const source = rows('!function $phase() !return "caller"', '!includedef ROUTE', 'A -> B : $phase()');
  assert.equal(expand(source, { definitions }).source, 'A -> B : caller\nA -> B : local\nA -> B : caller');
});

test('inherits the caller frame locals through a procedure', () => {
  const definitions = [record('TRANSFER', 'A -> B : $parcel $root')];
  const source = rows(
    '!$root="board"', '!procedure $make($parcel)', '!includedef TRANSFER', '!endprocedure', '$make("Label")',
  );
  assert.equal(expand(source, { definitions }).source, 'A -> B : Label board');
});

test('uses a computed definition name and the first matching registered ID', () => {
  const definitions = [record('ROUTE', 'class First'), record('Route', 'class Second')];
  const source = rows('!$name="route"', '!includedef $name', 'class Last');
  assert.deepEqual(parseText(source, { definitions }).nodes.map(node => node.id), ['First', 'Last']);
});

test('keeps an imported definition scope free of the caller definition registry', () => {
  const definitions = [
    record('ENTRY', '!includedef MORE\nA -> B : Visible'),
    record('MORE', 'A -> B : Would emit'),
  ];
  const result = expand('!includedef ENTRY', { definitions, sourceName: 'root.ink' });
  assert.equal(result.source, 'A -> B : Visible');
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.code, 'text-definition-noop');
  assert.equal(diagnostic.location.file, 'ENTRY.ink');
  assert.deepEqual(diagnostic.expansionTrace, [{ file: 'root.ink', line: 1, column: 1 }]);
});

test('maintains independent include-once sets at the root and on repeated definition imports', () => {
  const definitions = [record('BODY', '!include_once label.ink')];
  const include = createMemoryIncludeResolver({ 'label.ink': 'A -> B : Module' });
  const source = rows('!include_once label.ink', '!includedef BODY', '!includedef BODY');
  const seen = [];
  const result = expand(source, { definitions, include: request => { seen.push(request.target); return include(request); } });
  assert.equal(result.source, 'A -> B : Module\nA -> B : Module\nA -> B : Module');
  assert.deepEqual(seen, ['label.ink', 'label.ink', 'label.ink']);
});

test('uses supplied source text for nested diagnostics and preserves caller frames', () => {
  const definitions = [record('ERROR', '!assert 0 : "stopped"', 'definitions/visible.ink')];
  const result = compileText('!includedef ERROR', { sourceName: 'root.ink', definitions });
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'stopped');
  assert.equal(diagnostic.sourceLine, '!assert 0 : "stopped"');
  assert.equal(diagnostic.location.file, 'definitions/visible.ink');
  assert.deepEqual(diagnostic.expansionTrace, [{ file: 'root.ink', line: 1, column: 1 }]);
});

test('composes saved receipt traces and preserves physical UTF-16 source spans', () => {
  const prior = [{ file: 'definitions.ink', line: 4, column: 3 }];
  const from = { file: 'fragment.ink', line: 2, column: 5, expansionTrace: prior };
  const raw = '  class Visible';
  const definitions = [{
    id: 'FIXED',
    body: [{ raw, location: from, origins: [{ offset: 0, length: raw.length, location: from }] }],
    sources: { 'fragment.ink': '\n    ' + raw },
  }];
  const compiled = compileText('!includedef FIXED', { sourceName: 'root.ink', definitions });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const location = compiled.sourceMap['nodes.0'];
  assert.equal(location.file, 'fragment.ink');
  assert.equal(location.column, 7);
  assert.deepEqual(location.expansionTrace, [{ file: 'root.ink', line: 1, column: 1 }, ...prior]);
});

test('reports an incomplete registered body at its import', () => {
  const definitions = [{ ...record('STOP', 'A -> B : Early'), incomplete: true }];
  const output = preprocessText('!includedef STOP', { definitions, sourceName: 'root.ink' });
  const diagnostic = output.diagnostics[0];
  assert.equal(diagnostic.message, 'The referenced definition did not emit its closing envelope.');
  assert.equal(diagnostic.location.line, 1);
  assert.match(diagnostic.hint, /!endif/);
});

test('charges repeated source definitions to the existing input budget', () => {
  const definitions = [record('SAMPLE', 'A -> B : ' + 'a'.repeat(25), 'sample.ink', false)];
  const source = rows('!includedef SAMPLE', '!includedef SAMPLE');
  const result = preprocessText(source, { definitions, limits: { inputCharacters: 92 } });
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].location.line, 2);
  assert.match(result.diagnostics[0].message, /imports exceed their input character budget/);
  assert.match(result.partial.source, /A -> B :/);
});

test('limits retained source contexts and validates their identities', () => {
  const sources = Object.fromEntries(Array.from({ length: 1001 }, (_, index) => [`frame-${index}.ink`, '']));
  const many = preprocessText('class Root', { definitions: [{ id: 'BODY', body: [], sources }] });
  assert.equal(many.diagnostics[0].code, 'text-unsupported');
  assert.match(many.diagnostics[0].message, /1000 files/);
  const bad = preprocessText('class Root', { definitions: [{ id: 'BODY', body: [], sources: { '': 'channel' } }] });
  assert.equal(bad.diagnostics[0].message, 'Invalid source definition context.');
});

test('keeps archive capabilities added by an isolated definition in the source session', () => {
  const bytes = zipRecords([{ name: 'label.ink', source: 'class FromArchive' }]).bytes;
  const library = createMemoryLibraryResolver({ 'kit.zip': bytes });
  const definitions = [record('IMPORT', '!import kit.zip\n!include label.ink')];
  const source = rows('!includedef IMPORT', '!include label.ink');
  const result = expand(source, { definitions, library });
  assert.equal(result.source, 'class FromArchive\nclass FromArchive');
});

test('shares runtime order and preserves asynchronous physical module lookup within a definition', async () => {
  const definitions = [record('INBOX', '!include signal.ink', 'workflow/definition.ink')];
  const include = createMemoryIncludeResolver({ 'workflow/signal.ink': 'A -> B : %random(0,200)' });
  const source = rows('A -> B : %random(0,200)', '!includedef INBOX', 'A -> B : %random(0,200)');
  const seen = [];
  const asyncResult = await preprocessTextAsync(source, { definitions, include: async request => {
    seen.push([request.target, request.from]);
    return include(request);
  } });
  assert.deepEqual(asyncResult.value, expand(source, { definitions, include }));
  assert.equal(asyncResult.value.source, expand('A -> B : %random(0,200)\nA -> B : %random(0,200)\nA -> B : %random(0,200)').source);
  assert.deepEqual(seen, [['signal.ink', 'workflow/definition.ink']]);
});
