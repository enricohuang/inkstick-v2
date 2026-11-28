import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileDocumentSetAsync, createMemoryIncludeResolver, parseDocumentSet,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const receipt = (id, body, opener = `@startdef(id=${id})`) => rows(opener, body, '@enddef');
const view = body => rows('@startuml', body, '@enduml');
const run = (source, options = {}) => {
  const result = compileDocumentSet(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};
const last = result => result.input.documents.at(-1).diagram;
const labels = result => last(result).events.map(event => event.label);
const classes = result => last(result).nodes.map(node => node.id);

test('binds receipt values immediately and outstanding placeholders at the import', () => {
  const source = rows(receipt('BOX', '!$role ?= "Prepared"\nA -> B : $role and $target'),
    view('!$role="Caller"\n!$target="Desk"\n!includedef box\nB -> A : $role'));
  const packet = run(source);
  assert.deepEqual(labels(packet), ['Prepared and Desk', 'Caller']);
  assert.equal(packet.input.documents[0].diagram.title, '@startdef(id=BOX)');
});

test('keeps the first ID while executing duplicate receipts in order', () => {
  const source = rows(receipt('BOX', '!log first\nclass First'), receipt('box', '!log second\nclass Second'),
    view('!includedef BOX'));
  const packet = run(source);
  assert.deepEqual(classes(packet), ['First']);
  assert.deepEqual(packet.logs.map(row => row.text), ['first', 'second']);
});

test('uses the first explicit SDK record when a receipt declares its ID', () => {
  const definition = { id: 'BOX', body: [{ raw: 'class Supplied', location: { line: 1, column: 1, file: 'options.ink' } }] };
  const source = rows(receipt('BOX', '!log declared\nclass Declared'), view('!includedef box'));
  const packet = run(source, { definitions: [definition] });
  assert.deepEqual(classes(packet), ['Supplied']);
  assert.deepEqual(packet.logs.map(row => row.text), ['declared']);
});

test('excludes named, indented, decorated and trailing-space receipt headers from registration', () => {
  const source = rows(receipt('ONE', 'class First', '@startdef(id=ONE) first-receipt'),
    receipt('TWO', 'class Second', '  @startdef(id=TWO)'),
    '// @startdef(id=THREE)', '// class Third', '// @enddef',
    receipt('FOUR', 'class Fourth', '@startdef(id=FOUR) '),
    view('!includedef ONE\n!includedef TWO\n!includedef THREE\n!includedef FOUR\nclass Main'));
  const packet = run(source);
  assert.deepEqual(classes(packet), ['Main']);
  assert.equal(packet.input.documents.length, 5);
  assert.deepEqual(packet.diagnostics.map(diagnostic => diagnostic.code), Array(4).fill('text-definition-noop'));
});

test('recognizes exact whitespace-bearing names and case-variant declarations', () => {
  const source = rows(receipt('desk floor', 'class Main', '@startDEF(ID=desk floor)'), view('!includedef DESK FLOOR'));
  const packet = run(source);
  assert.deepEqual(classes(packet), ['Main']);
  assert.equal(packet.input.documents[0].sourceId, 'desk floor');
});

test('queries prior definitions from later receipts and retains both import levels', () => {
  const source = rows(receipt('FIRST', 'class Visible'), receipt('SECOND', '!includedef FIRST'),
    view('!includedef SECOND'));
  const packet = run(source, { sourceName: 'review.ink' });
  assert.deepEqual(classes(packet), ['Visible']);
  const location = packet.sourceMap['documents.2.diagram.nodes.0'];
  assert.deepEqual(location, {
    file: 'review.ink', line: 2, column: 1,
    expansionTrace: [
      { file: 'review.ink', line: 8, column: 1 }, { file: 'review.ink', line: 5, column: 1 },
    ],
  });
});

test('reports self and forward imports at receipt time and still prepares its body', () => {
  const source = rows(receipt('FIRST', '!includedef FIRST\n!includedef NEXT\nclass First'),
    receipt('NEXT', 'class Next'), view('!includedef FIRST\n!includedef NEXT'));
  const packet = run(source);
  assert.deepEqual(classes(packet), ['First', 'Next']);
  assert.deepEqual(packet.diagnostics.map(row => [row.path, row.location.line]), [
    ['documents.0.diagram', 2], ['documents.0.diagram', 3],
  ]);
});

test('runs a module include only at receipt time and retains its physical origins', () => {
  const resolver = createMemoryIncludeResolver({ 'sub.ink': '!log read module\n  class Stored' });
  const seen = [];
  const packet = run(rows(receipt('BOX', '!include sub.ink'), view('!includedef BOX')), {
    sourceName:'packet.ink', include: request => { seen.push(request.target); return resolver(request); },
  });
  assert.deepEqual(seen, ['sub.ink']);
  assert.deepEqual(packet.logs.map(row => row.text), ['read module']);
  assert.equal(packet.sources['sub.ink'], '!log read module\n  class Stored');
  assert.deepEqual(packet.sourceMap['documents.1.diagram.nodes.0'], {
    file: 'sub.ink', line: 2, column: 3, expansionTrace: [
      { file: 'packet.ink', line: 5, column: 1 }, { file: 'packet.ink', line: 2, column: 1 },
    ],
  });
});

test('uses an already expanded module for a later family syntax diagnostic', () => {
  const include = createMemoryIncludeResolver({ 'sub.ink': 'class Valid\nclass' });
  const source = rows(receipt('BOX', '!include sub.ink'), view('!includedef BOX'));
  const packet = compileDocumentSet(source, { include, sourceName: 'packet.ink' });
  assert.equal(packet.ok, false);
  const diagnostic = packet.diagnostics.find(row => row.severity === 'error');
  assert.equal(diagnostic.location.file, 'sub.ink');
  assert.equal(diagnostic.sourceLine, 'class');
  assert.deepEqual(diagnostic.expansionTrace.map(row => row.line), [5, 2]);
});

test('retains a failed receipt prefix for later views without replaying logs', () => {
  const source = rows(receipt('BOX', 'class Recovered\n!log before\n!assert 0 : "blocked"'),
    receipt('box', 'class Duplicate'), view('!includedef BOX\n!log after'));
  const packet = compileDocumentSet(source, { sourceName: 'packet.ink' });
  assert.equal(packet.ok, false);
  assert.deepEqual(packet.diagnostics.map(row => row.message), ['blocked']);
  assert.deepEqual(packet.logs.map(row => row.text), ['before', 'after']);
  assert.equal(packet.sourceMap['documents.2.diagram.nodes.0'].line, 2);
});

test('reports a missing closure after a successful conditional receipt', () => {
  const source = rows(receipt('BOX', '!if 0\nclass Skipped'), view('!includedef BOX\nclass Main'));
  const result = compileDocumentSet(source);
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics.find(row => row.severity === 'error');
  assert.equal(diagnostic.path, 'documents.1.diagram');
  assert.match(diagnostic.message, /did not emit its closing envelope/);
  assert.match(diagnostic.hint, /!endif/);
});

test('keeps ordinary presentation rows and drops ignored receipt export options', () => {
  const source = rows(receipt('BOX', '!option svgTitle Ignored\n!option handwritten true\ntitle Imported\nclass Visible'),
    view('!includedef BOX'));
  const packet = run(source);
  assert.equal(last(packet).title, 'Imported');
  assert.deepEqual(packet.diagnostics.map(row => row.code), ['text-definition-option-noop', 'text-definition-option-noop']);
  assert.deepEqual(classes(packet), ['Visible']);
});

test('executes a directive emitted as a literal macro row only at import time', () => {
  const source = rows(receipt('BOX', '!define Save(v) !log v\nSave(Next pass)\nclass Visible'),
    view('!log before\n!includedef BOX\n!log after'));
  const packet = run(source);
  assert.deepEqual(packet.logs.map(row => row.text), ['before', 'Next pass', 'after']);
});

test('reuses bound runtime output while reinitializing each ordinary envelope', () => {
  const source = rows(receipt('BOX', 'A -> B : %random(0,200)'),
    view('A -> B : %random(0,200)\n!includedef BOX\nA -> B : %random(0,200)'),
    view('!includedef BOX\nA -> B : %random(0,200)'));
  const packet = run(source);
  const intermediate = packet.input.documents[1].diagram.events.map(event => event.label);
  assert.deepEqual(labels(packet), [intermediate[0], intermediate[0]]);
  assert.equal(intermediate[0], intermediate[1]);
  assert.notEqual(intermediate[1], intermediate[2]);
});

test('keeps the same result with asynchronous module resolution', async () => {
  const source = rows(receipt('BOX', '!include module.ink'), view('!includedef BOX'));
  const include = createMemoryIncludeResolver({ 'module.ink': 'A -> B : asynchronous' });
  const expected = run(source, { include });
  const actual = await compileDocumentSetAsync(source, { include:async request => include(request) });
  assert.deepEqual(actual, expected);
});

test('lowers imported model content through document-set validation', () => {
  const source = rows(receipt('BOX', 'A -> B : shipped'), view('!includedef BOX'));
  const packet = parseDocumentSet(source);
  assert.equal(packet.documents[1].diagram.type, 'sequence');
  assert.equal(packet.documents[1].diagram.events[0].label, 'shipped');
  assert.equal(packet.documents[1].diagram.version, 1);
});
