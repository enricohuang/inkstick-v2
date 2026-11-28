import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileText, createMemoryIncludeResolver, createMemoryLibraryResolver,
  preprocessText, preprocessTextAsync,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const text = (source, options) => {
  const parsed = preprocessText(source, options);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  return parsed.value.source;
};
const source = lines => lines.join('\n');

test('evaluates block and inline return functions as values and in tight display calls', () => {
  const authored = source([
    '!function $label($word, $index)',
    '!return $word + "-" + $index',
    '!endfunction',
    '!function $increment($value) !return $value + 1',
    '!$receipt = $label("Tray", $increment(6))',
    'Intake -> Review : $receipt $label("Desk", 5)',
  ]);
  assert.equal(text(authored), 'Intake -> Review : Tray-7 Desk-5');
  assert.equal(compileText(authored).input.events[0].label, 'Tray-7 Desk-5');
});

test('executes only the selected branch and returns immediately from a nested block', () => {
  const authored = source([
    '!function $select($n)',
    '!if $n > 2',
    '!return "More"',
    '!else',
    '!return "Less"',
    '!endif',
    '!assert 0 : "unreachable"',
    '!endfunction',
    'A -> B : $select(1) $select(3)',
  ]);
  assert.equal(text(authored), 'A -> B : Less More');
});

test('shadows root variables with local parameters and updates globals deliberately', () => {
  const authored = source([
    '!$number = 10',
    '!$shared = 4',
    '!function $step($number)',
    '!local $shared = 20',
    '!$number = $number + 1',
    '!global $result = $shared + $number',
    '!$temporary = "callee"',
    '!return $result',
    '!endfunction',
    'A -> B : $step(2) $number $shared $result $temporary',
    '!function $change()',
    '!$number = 15',
    '!return $number',
    '!endfunction',
    'B -> A : $change() $number',
  ]);
  assert.equal(text(authored), 'A -> B : 23 10 4 23 $temporary\nB -> A : 15 15');
});

test('nested calls observe globals and their own locals independently', () => {
  const authored = source([
    '!$globalValue = 7',
    '!function $inside($argument) !return $argument + $globalValue + " " + $outerName',
    '!function $outside($outerName)',
    '!$innerResult = $inside($outerName)',
    '!return $innerResult + " " + $outerName',
    '!endfunction',
    'A -> B : $outside(3)',
  ]);
  assert.equal(text(authored), 'A -> B : 10 $outerName 3');
});

test('recurses through value calls and enforces the shared include and call depth', () => {
  const authored = source([
    '!function $fact($n)',
    '!if $n <= 1',
    '!return 1',
    '!endif',
    '!return $n * $fact($n - 1)',
    '!endfunction',
    'A -> B : $fact(5)',
  ]);
  assert.equal(text(authored), 'A -> B : 120');
  const limited = preprocessText(authored, { sourceName: 'math.ink', limits: { callDepth: 3 } });
  const diagnostic = limited.diagnostics[0];
  assert.equal(diagnostic.code, 'text-unsupported');
  assert.equal(diagnostic.message, 'Preprocessing call depth exceeded.');
  assert.equal(diagnostic.location.line, 5);
  assert.equal(diagnostic.expansionTrace.length, 3);
});

test('preserves exact JSON in a user function and keeps the original value after edits', () => {
  const authored = source([
    '!function $put($data) !return %json_set($data, "label", "ready")',
    '!$original = {"label":"draft","id":90071992547409937}',
    '!$changed = $put($original)',
    'A -> B : $changed.label $original.label $changed.id',
  ]);
  assert.equal(text(authored), 'A -> B : ready draft 90071992547409937');
});

test('returns reference values without rescanning their generated output', () => {
  const authored = source([
    '!function $literal() !return %dollar() + "name"',
    '!$name = "resolved"',
    'A -> B : $literal()',
  ]);
  assert.equal(text(authored), 'A -> B : $name');
});

test('preserves bare function names, literal sigil prefixes and the spaced end marker', () => {
  const authored = source([
    '!function bump(value)',
    '!return value + 1',
    '!end function',
    'A -> B : bump(2) $bump(4) %bump(7) bump (9)',
  ]);
  assert.equal(text(authored), 'A -> B : 3 $5 %8 bump (9)');
});

test('defines functions in source order, distinguishes variables and removes callable names', () => {
  const authored = source([
    '!if 0',
    '!function $unused() !return 1',
    '!endif',
    '!function $route() !return "Old"',
    '!function $route() !return "New"',
    '!ifdef $route',
    'A -> B : $route() %variable_exists("$route") $unused()',
    '!endif',
    '!undef $route',
    'A -> B : $route()',
  ]);
  assert.equal(text(authored), 'A -> B : New 0 $unused()\nA -> B : $route()');
});

test('reports malformed function declarations, wrong arity and invalid returns with locations', () => {
  for (const [input, message, line, column] of [
    ['!function $bad($x,$x) !return $x', 'Duplicate parameter name.', 1, 1],
    ['!function $bare\n!return 1\n!endfunction', 'Expected a callable parameter list.', 1, 1],
    ['!function $arity($x) !return $x\nA -> B: $arity()', 'No matching $arity signature for these arguments.', 2, 9],
    ['!return "outside"', '!return is only valid in a return function.', 1, 1],
    ['!function $bad()\nclass NotAllowed\n!return 1\n!endfunction\nA -> B: $bad()',
      'Return functions cannot emit diagram text.', 2, 1],
  ]) {
    const result = preprocessText(input, { sourceName: 'functions.ink' });
    assert.equal(result.ok, false);
    const diagnostic = result.diagnostics[0];
    assert.equal(diagnostic.message, message);
    assert.deepEqual(diagnostic.location, { file: 'functions.ink', line, column });
  }
});

test('reports a missing return from the definition with the originating call site', () => {
  const result = preprocessText('!function $empty()\n!$local = 1\n!endfunction\nA -> B: $empty()', {
    sourceName: 'functions.ink',
  });
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'Function $empty reached its end without !return.');
  assert.deepEqual(diagnostic.location, { file: 'functions.ink', line: 1, column: 1 });
  assert.deepEqual(diagnostic.expansionTrace, [{ file: 'functions.ink', line: 4, column: 9 }]);
});

test('keeps an async function frame live across lookup and evaluates arguments before the callee', async () => {
  const modules = {
    'deck/tools.ink': '!function $read($prefix) !return $prefix + %load_json("trips.json").name',
    'deck/trips.json': '{"name":"Dock"}',
    'seed.json': '{"prefix":"Ship-"}',
  };
  const include = createMemoryIncludeResolver(modules);
  const authored = '!include deck/tools.ink\nA -> B : $read(%load_json("seed.json").prefix)';
  const seen = [];
  const asyncResult = await preprocessTextAsync(authored, { include: async request => {
    seen.push([request.target, request.from]);
    return include(request);
  } });
  assert.deepEqual(asyncResult, preprocessText(authored, { include }));
  assert.equal(asyncResult.value.source, 'A -> B : Ship-Dock');
  assert.deepEqual(seen, [['deck/tools.ink', undefined], ['seed.json', undefined], ['trips.json', 'deck/tools.ink']]);
});

test('uses each archive function definition location and keeps packet registries independent', () => {
  const archive = zipRecords([{ name: 'kit/source.ink', source: '!function $file() !return %filename()' }]).bytes;
  const library = createMemoryLibraryResolver({ 'modules.zip': archive });
  const authored = source([
    '@startuml', '!import modules.zip', '!include kit/source.ink', 'A -> B : $file()', '@enduml',
    '@startuml', 'A -> B : $file()', '@enduml',
  ]);
  const compiled = compileDocumentSet(authored, { library });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const labels = compiled.input.documents.map(row => row.diagram.events[0].label);
  assert.deepEqual(labels, ['source.ink', '$file()']);
});

test('checks a signature before any archive or JSON argument effects can execute', () => {
  const seen = [];
  const result = preprocessText('!function $empty() !return 0\nA -> B : $empty(%file_exists("unexpected.ink"))', {
    include: request => { seen.push(request.target); return undefined; },
  });
  assert.deepEqual(seen, []);
  assert.equal(result.diagnostics[0].message, 'No matching $empty signature for these arguments.');
});
