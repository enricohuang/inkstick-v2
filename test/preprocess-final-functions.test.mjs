import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileDocumentSet, compileText, createMemoryIncludeResolver, preprocessText } from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const text = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('protects only the final arity and still selects the shortest available signature', () => {
  const source = rows(
    '!final function $score($item) !return $item + 10',
    '!function $score($item, $factor = 2) !return $item * $factor',
    'A -> B : $score(4) $score(4, 3) $score($item=4,$factor=5)',
  );
  assert.equal(text(source), 'A -> B : 14 12 20');
});

test('rejects a different spelling of the same final arity at the replacement declaration', () => {
  const source = rows(
    '!final function $step($number) !return $number + 1',
    '!log declared',
    '  !function $step($other = 0) !return $other + 7',
    'A -> B : $step(4)',
  );
  const result = preprocessText(source, { sourceName: 'functions.ink' });
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'Final function $step cannot be redefined.');
  assert.deepEqual(diagnostic.location, { file: 'functions.ink', line: 3, column: 3 });
  assert.deepEqual(result.logs.map(log => log.text), ['declared']);
});

test('allows a final declaration to replace an ordinary signature', () => {
  const source = rows(
    '!function $target() !return "Before"',
    '!final function $target() !return "After"',
    'A -> B : $target()',
  );
  assert.equal(text(source), 'A -> B : After');
});

test('can remove all final and ordinary signatures with an explicit undefine', () => {
  const source = rows(
    '!final function $mode() !return 1',
    '!function $mode($n) !return $n + 10',
    '!undef $mode',
    'A -> B : %function_exists("$mode") $mode(4)',
    '!function $mode() !return 2',
    'A -> B : %function_exists("$mode") $mode()',
  );
  assert.equal(text(source), 'A -> B : 0 $mode(4)\nA -> B : 1 2');
});

test('checks exact callable names and supports computed names and builtin names', () => {
  const source = rows(
    '!function $when() !return 1',
    '!$name = "$when"',
    'A -> B : %function_exists($name) %function_exists("when") %function_exists("%now") %function_exists("%function_exists")',
    'A -> B : %function_exists("$missing")',
  );
  assert.equal(text(source), 'A -> B : 1 0 1 1\nA -> B : 0');
});

test('keeps functions and variables in distinct lookup namespaces', () => {
  const source = rows(
    '!$number = 2',
    '!function $step() !return 8',
    'A -> B : %function_exists("$number") %variable_exists("$number") %function_exists("$step") %variable_exists("$step")',
  );
  assert.equal(text(source), 'A -> B : 0 1 1 0');
  assert.match(preprocessText('A -> B : %function_exists()').diagnostics[0].message, /Invalid argument count/);
});

test('keeps a final signature from an included module and preserves source positions', () => {
  const include = createMemoryIncludeResolver({ 'modules/functions.ink': '! final function $desk() !return "Review"' });
  const authored = '!include modules/functions.ink\nA -> B : $desk()';
  const result = compileText(authored, { include, sourceName: 'root.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.events[0].label, 'Review');
  const failure = preprocessText(authored + '\n!final function $desk() !return "Close"', { include, sourceName: 'root.ink' });
  assert.equal(failure.diagnostics[0].location.file, 'root.ink');
  assert.equal(failure.diagnostics[0].location.line, 3);
  assert.match(failure.diagnostics[0].message, /Final function/);
});

test('executes final declarations only in their selected branch and document scope', () => {
  const source = rows(
    '@startuml',
    '!final function $step() !return 7',
    '!if 0',
    '!function $step() !return 8',
    '!endif',
    'A -> B : %function_exists("$step") $step()',
    '@enduml',
    '@startuml',
    'A -> B : %function_exists("$step")',
    '@enduml',
  );
  const result = compileDocumentSet(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.documents.map(row => row.diagram.events[0].label), ['1 7', '0']);
});
