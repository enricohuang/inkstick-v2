import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, parseText, preprocessText, preprocessTextAsync } from '../dist/index.js';

const rows = (...values) => values.join('\n');
const label = '!define LABEL(item,status) item is status';
const text = (source, options) => {
  const parsed = preprocessText(source, options);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  return parsed.value;
};

test('emits ordered text from standalone function-like macro calls', () => {
  const source = rows('!define SEND(from,to) from -> to : arrived', 'SEND(Intake, Review)');
  assert.equal(text(source).source, 'Intake -> Review : arrived');
  assert.deepEqual(parseText(source), parseText('Intake -> Review : arrived'));
});

test('continues substituting the caller suffix after a one-row macro', () => {
  const source = rows(label, '!$dock="Review"', 'A -> B : LABEL(Tray,ready) to $dock and LABEL(Desk,open)');
  assert.equal(text(source).source, 'A -> B : Tray is ready to Review and Desk is open');
});

test('accepts unquoted text and exact keyword names with lexical scopes', () => {
  const source = rows(label, 'A -> B : LABEL(status=on hold,item=Desk west)', 'A -> B: item status');
  assert.equal(text(source).source, 'A -> B : Desk west is on hold\nA -> B: item status');
});

test('inherits plain define values and preserves source token pasting', () => {
  const source = rows('!define DEST Intake', '!define NAME(prefix) prefix##Desk', 'A -> B : NAME(Review) at DEST');
  assert.equal(text(source).source, 'A -> B : ReviewDesk at Intake');
});

test('keeps double hash characters following a source-emitting macro call', () => {
  const source = rows('!define LABEL(item) item', '!$tail="closed"', 'A -> B : LABEL(Ready)##$tail');
  assert.equal(text(source).source, 'A -> B : Ready##closed');
});

test('treats directive-like macro body text as authored output', () => {
  const requests = [];
  const source = rows('!define OUT(path) !include path', 'OUT(parts.ink)');
  const outcome = text(source, { include: request => { requests.push(request.target); return undefined; } });
  assert.equal(outcome.source, '!include parts.ink');
  assert.deepEqual(requests, []);
});

test('leaves earlier legacy plain text replacement active when the parentheses are separated', () => {
  const source = rows('!define ALIAS (item) item', 'A -> B: ALIAS(plain)');
  assert.equal(text(source).source, 'A -> B: (item) item(plain)');
});

test('removes macro names with undefine and checks them through callable discovery', () => {
  const source = rows('!define WORD(item) item', 'A -> B: %function_exists("WORD") WORD(yes)',
    '!undef WORD', 'A -> B: %function_exists("WORD") WORD(yes)');
  assert.equal(text(source).source, 'A -> B: 1 yes\nA -> B: 0 WORD(yes)');
});

test('validates distinct required names only when a legacy declaration executes', () => {
  const bad = '!define WORD(item,item) item';
  const inactive = rows('!if 0', bad, '!endif', 'A -> B : clean');
  assert.equal(text(inactive).source, 'A -> B : clean');
  for (const source of [bad, '!define WORD(item=1) item']) {
    const result = preprocessText(source, { sourceName: 'macro.ink' });
    assert.equal(result.diagnostics[0].message, 'Expected unique macro parameter names.');
    assert.deepEqual(result.diagnostics[0].location, { file: 'macro.ink', line: 1, column: 1 });
  }
});

test('preserves final arities across the shared function and macro registry', () => {
  const conflict = rows('!final function LABEL(x,y) !return x+y', label);
  assert.equal(preprocessText(conflict).diagnostics[0].message, 'Final function LABEL cannot be redefined.');
});

test('replaces a multiline caller remainder and retains generated physical origins', () => {
  const authored = rows(
    '!procedure $steps($word)', '$word', 'B --> A : Confirmed', '!endprocedure',
    '!define NEXT(word) $steps(word)',
    'A -> B : start NEXT(Queued) suffix',
  );
  const outcome = text(authored, { sourceName: 'macro.ink' });
  assert.equal(outcome.source, 'A -> B : start Queued\nB --> A : Confirmed');
  assert.equal(outcome.diagnostics[0].code, 'preprocess-inline-macro-tail');
  assert.equal(outcome.diagnostics[0].location.line, 6);
  assert.equal(outcome.lines[1].location.line, 3);
});

test('supports dynamic emission from legacy macros using already evaluated values', async () => {
  const source = rows('!define SEND(a,b) a -> b : Ready',
    '!$target="SEND"', '%invoke_procedure($target,"Intake","Review")');
  const sync = text(source);
  assert.deepEqual((await preprocessTextAsync(source)).value, sync);
  assert.equal(sync.source, 'Intake -> Review : Ready');
});

test('preserves later substitutions and an empty row from an empty macro body', () => {
  const source = rows('!define NIL()', '!$tail="after"', 'NIL()', 'A -> B : before NIL() $tail');
  const result = text(source);
  assert.equal(result.source, '\nA -> B : before  after');
  assert.deepEqual(result.diagnostics, []);
});

test('retains definition columns when a builtin call in a macro body fails', () => {
  const declaration = '!define LOOKUP() %file_exists()';
  const source = rows(declaration, 'A -> B: LOOKUP()');
  const result = preprocessText(source, { sourceName: 'macros.ink' });
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'Invalid argument count for %file_exists.');
  assert.deepEqual(diagnostic.location, { file: 'macros.ink', line: 1, column: declaration.indexOf('%file_exists') + 1 });
  assert.equal(diagnostic.expansionTrace[0].line, 2);
  const compiled = compileText(source);
  assert.equal(compiled.ok, false);
});
