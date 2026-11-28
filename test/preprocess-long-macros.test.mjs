import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileText, createMemoryIncludeResolver, createMemoryLibraryResolver, parseText,
  preprocessText, preprocessTextAsync, rendererNames, renderSvg,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const rows = (...lines) => lines.join('\n');
const macro = (heading, body, end = '!enddefinelong') => rows(`!definelong ${heading}`, body, end);
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
};

test('instantiates multiline source from a zero-argument macro and compiles the same diagram', () => {
  const body = 'A -> B : first\nB --> A : next';
  const source = rows(macro('CALLS', body), 'CALLS()');
  assert.equal(expand(source).source, body);
  assert.deepEqual(parseText(source), parseText(body));
});

test('recognizes all documented and compatibility closing spellings', () => {
  for (const end of ['!enddefinelong', '!enddefine', '!end definelong']) {
    const source = rows(macro('STEP()', 'A -> B : one', end), 'STEP()');
    assert.equal(expand(source).source, 'A -> B : one');
  }
});

test('requires parentheses at the call site even for a zero-argument declaration', () => {
  const source = rows(macro('STEP', 'ready'), 'A -> B : STEP STEP()');
  assert.equal(expand(source).source, 'A -> B : STEP ready');
});

test('supports trailing defaults, keywords and unquoted text in long macro signatures', () => {
  const declaration = macro('UPDATE(item, status="waiting")', 'A -> B : item status');
  const source = rows(declaration, 'UPDATE(Queue desk)', 'UPDATE(status=ready for review,item=Dock)');
  assert.equal(expand(source).source, 'A -> B : Queue desk waiting\nA -> B : Dock ready for review');
});

test('executes conditionals, loops and logs in the macro body', () => {
  const declaration = macro('REPORT(active)', rows(
    '!if active', '!log started', '!foreach evt in ["first","second"]', 'A -> B : evt', '!endfor', '!endif',
  ));
  const outcome = expand(rows(declaration, 'REPORT(0)', 'REPORT(1)'));
  assert.equal(outcome.source, 'A -> B : first\nA -> B : second');
  assert.deepEqual(outcome.logs.map(log => log.text), ['started']);
});

test('resumes scanning after a single-row output from a long macro', () => {
  const source = rows(macro('FLAG(a)', 'a'), '!$tail="ready"', 'A -> B: FLAG(Rail) $tail FLAG(Review)');
  assert.equal(expand(source).source, 'A -> B: Rail ready Review');
});

test('locates a multiline macro tail warning and generated output separately', () => {
  const body = 'ready\nB --> A : booked';
  const call = 'A -> B : status ROWS() $tail';
  const source = rows(macro('ROWS()', body), call);
  const result = expand(source, { sourceName: 'macro.ink' });
  assert.equal(result.source, 'A -> B : status ready\nB --> A : booked');
  const warning = result.diagnostics[0];
  assert.equal(warning.code, 'preprocess-inline-macro-tail');
  assert.deepEqual(warning.location, { file: 'macro.ink', line: 5, column: call.indexOf('$tail') });
  assert.equal(result.lines[1].location.line, 3);
  assert.equal(result.lines[1].location.expansionTrace[0].column, call.indexOf('ROWS') + 1);
});

test('allows dynamic invocation and nested short macro source emission', () => {
  const body = rows('!define COLUMN(item) Deployment item', 'A -> B : COLUMN($name)');
  const source = rows(macro('ROWS($name)', body), '%invoke_procedure("ROWS","Desk")');
  assert.equal(expand(source).source, 'A -> B : Deployment Desk');
});

test('reports an unclosed declaration or malformed closing marker where authored', () => {
  for (const [source, message, line] of [
    ['!definelong RUN\nA -> B : active\nRUN()', 'Unclosed preprocessing block; expected !enddefinelong.', 1],
    ['!definelong RUN extra\n!enddefinelong', 'Expected a callable name and parameter list.', 1],
    ['!definelong RUN() extra\n!enddefinelong', 'Only a return function can use an inline !return.', 1],
    ['!definelong RUN\nA -> B : active\n!enddefine extra', 'Block closer takes no arguments.', 3],
  ]) {
    const result = preprocessText(source, { sourceName: 'dispatch.ink' });
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file: 'dispatch.ink', line, column: 1 });
  }
});

test('applies final declarations across short and long macros at matching arity', () => {
  const source = rows('!final definelong LOCK(x)', 'A -> B : x', '!enddefinelong',
    '!define LOCK(x) ignored');
  const result = preprocessText(source);
  assert.equal(result.diagnostics[0].message, 'Final function LOCK cannot be redefined.');
  assert.equal(result.diagnostics[0].location.line, 4);
});

test('keeps archive-relative includes at the physical long macro body location', () => {
  const archive = zipRecords([
    { name: 'board/macros.ink', source: macro('ROUTE()', '!include label.ink') },
    { name: 'board/label.ink', source: 'A -> B : Cargo' },
  ]).bytes;
  const library = createMemoryLibraryResolver({ 'board.zip': archive });
  const source = rows('!import board.zip', '!include board/macros.ink', 'ROUTE()');
  const result = expand(source, { library, sourceName: 'root.ink' });
  assert.equal(result.source, 'A -> B : Cargo');
  assert.equal(result.lines[0].location.file, 'archive:///board.zip/board/label.ink');
  assert.deepEqual(result.lines[0].trace.map(frame => frame.file), ['root.ink', 'archive:///board.zip/board/macros.ink']);
});

test('lowers an emitted structural page boundary through the same document-set reader', () => {
  const source = rows(macro('SHEETS()', 'class First\nnewpage\nclass Second'), 'SHEETS()');
  const compiled = compileDocumentSet(source);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.deepEqual(compiled.input.documents.map(entry => entry.diagram.nodes[0].id), ['First', 'Second']);
});

test('retains the async module resource and preserves seeded backend output', async () => {
  const include = createMemoryIncludeResolver({ 'dispatch.ink': 'A -> B : noted' });
  const source = rows(macro('QUEUE', '!include dispatch.ink'), 'QUEUE()');
  const result = await preprocessTextAsync(source, { include: async request => include(request) });
  assert.deepEqual(result.value, expand(source, { include }));
  for (const renderer of rendererNames)
    assert.equal(await renderSvg(source, { renderer, preprocess: { include } }),
      await renderSvg('A -> B : noted', { renderer }));
});

test('uses the shared call depth and rejects a return statement in a long macro', () => {
  const loop = preprocessText(rows(macro('REPEAT', 'REPEAT()'), 'REPEAT()'), { limits: { callDepth: 4 } });
  assert.equal(loop.diagnostics[0].code, 'text-unsupported');
  assert.equal(loop.diagnostics[0].expansionTrace.length, 4);
  const returned = compileText(rows(macro('VALUE', '!return 3'), 'VALUE()'));
  assert.equal(returned.diagnostics[0].message, '!return is only valid in a return function.');
});
