import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '../dist/index.js';

const program = (...rows) => rows.join('\n');
const expand = (input, options) => {
  const result = preprocessText(input, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('binds trailing defaults after earlier parameters and sees globals from the current call', () => {
  const authored = program(
    '!$root=4',
    '!function $total($x, $y = $x + $root) !return $x + $y',
    'A -> B : $total(2)',
    '!$root=9',
    'A -> B : $total(2) $total(2,3)',
  );
  assert.equal(expand(authored), 'A -> B : 8\nA -> B : 13 5');
});

test('retains nested calls, quoted commas, parentheses and exact JSON defaults', () => {
  const authored = program(
    '!function $pair($s, $object = {"label": "gate, (north)", "id": 90071992547409937}, $all = ["east", "desk)"])',
    '!return $s + " " + $object.label + " " + $object.id + " " + $all[1]',
    '!endfunction',
    '!function $prefix($x = $pair("slot")) !return $x',
    'A -> B : $prefix()',
  );
  assert.equal(expand(authored), 'A -> B : slot gate, (north) 90071992547409937 desk)');
});

test('evaluates default expressions only when their arguments are omitted', () => {
  const trace = [];
  const include = request => {
    trace.push(request.target);
    return { id: request.target, source: '{"capacity":7}' };
  };
  const authored = program(
    '!function $size($n = %load_json("desk.json").capacity) !return $n',
    'A -> B : $size(8) $size()',
  );
  assert.equal(expand(authored, { include }), 'A -> B : 8 7');
  assert.deepEqual(trace, ['desk.json']);
});

test('binds exact keyword names with a positional prefix and equality expressions', () => {
  const authored = program(
    '!function $mix($value, $low = 3, $high = 9) !return $value + ":" + $low + ":" + $high',
    'A -> B : $mix(7, $high=10) $mix($high = 11, $value=4, $low = 5 == 5)',
  );
  assert.equal(expand(authored), 'A -> B : 7:3:10 4:1:11');
});

test('evaluates out-of-order keywords in declaration order using the caller frame', () => {
  const authored = program(
    '!function $pair($a, $b) !return $a + " " + $b',
    '!function $from($outside) !return $pair($b = $outside * 2, $a = $outside)',
    'A -> B : $pair($b = %random(0,50), $a = %random(0,50)) %random(0,50)',
    'A -> B : $from(5)',
  );
  const reference = expand('A -> B : %random(0,50) %random(0,50) %random(0,50)');
  assert.equal(expand(authored), reference + '\nA -> B : 5 10');
});

test('chooses the shortest compatible overload and can skip a shorter name mismatch', () => {
  const authored = program(
    '!function $route($x, $desk = 2) !return "desk:" + $x * $desk',
    '!function $route($value) !return "short:" + $value',
    'A -> B : $route(4) $route($x=4) $route(4,3)',
  );
  assert.equal(expand(authored), 'A -> B : short:4 desk:8 desk:12');
});

test('replaces only the exact arity when redefining or removing an overload set', () => {
  const authored = program(
    '!function $f($x) !return $x',
    '!function $f($x,$y) !return $x*$y',
    '!function $f($x) !return $x+10',
    'A -> B : $f(2) $f(2,4)',
    '!undef $f',
    'A -> B : $f(2) $f(2,4)',
  );
  assert.equal(expand(authored), 'A -> B : 12 8\nA -> B : $f(2) $f(2,4)');
});

test('rejects unknown or differently spelled keywords before evaluating their arguments', () => {
  const heard = [];
  const result = preprocessText('!function $route($desk) !return $desk\nA -> B: $route(desk=%file_exists("would-run"))', {
    include: request => heard.push(request.target),
  });
  assert.equal(result.diagnostics[0].message, 'No matching $route signature for these arguments.');
  assert.deepEqual(heard, []);
});

test('distinguishes duplicate names, duplicate positional binding and a trailing positional argument', () => {
  const header = '!function $pick($first, $next = 2, $last = 3) !return $first';
  for (const [call, message] of [
    ['$pick($first=1,$first=2)', 'Duplicate keyword or positional argument after a keyword.'],
    ['$pick($next=2,1)', 'Duplicate keyword or positional argument after a keyword.'],
    ['$pick(1,$first=2)', 'Argument $first is supplied twice.'],
    ['$pick($next=2)', 'No matching $pick signature for these arguments.'],
  ]) {
    const result = preprocessText(program(header, `A -> B: ${call}`), { sourceName: 'bindings.ink' });
    const diagnostic = result.diagnostics[0];
    assert.equal(diagnostic.message, message);
    assert.deepEqual(diagnostic.location, { line: 2, column: 9, file: 'bindings.ink' });
  }
});

test('locates invalid declaration ordering and invalid placeholders', () => {
  const invalid = preprocessText('!function $bad($optional=1,$required) !return $optional');
  assert.equal(invalid.diagnostics[0].message, 'Only trailing parameters may have defaults.');
  const header = '!function $f($a,$b) !return $a';
  for (const args of ['$f(,3)', '$f(1,2,)']) {
    const result = preprocessText(program(header, `A -> B: ${args}`));
    assert.equal(result.diagnostics[0].message, 'Expected an argument.');
    assert.equal(result.diagnostics[0].location.line, 2);
  }
});

test('evaluates defaults relative to their module and explicit arguments relative to the caller', async () => {
  const supplied = createMemoryIncludeResolver({
    'deck/functions.ink': '!function $delivery($source, $to=%load_json("account.json").location) !return $source+" "+$to',
    'deck/account.json': '{"location":"Depot"}',
    'shipment.json': '{"origin":"Ship"}',
  });
  const trace = [];
  const authored = program('!include deck/functions.ink', 'A -> B : $delivery(%load_json("shipment.json").origin)');
  const outcome = await preprocessTextAsync(authored, { include: async request => {
    trace.push([request.target, request.from]);
    return supplied(request);
  } });
  assert.equal(outcome.value.source, 'A -> B : Ship Depot');
  assert.deepEqual(trace, [
    ['deck/functions.ink', undefined], ['shipment.json', undefined], ['account.json', 'deck/functions.ink'],
  ]);
});

test('executes an earlier default before reading a later explicit keyword', () => {
  const authored = program(
    '!$visible = "Old"',
    '!function $update()',
    '!global $visible = "New"',
    '!return "Default"',
    '!endfunction',
    '!function $scope($a = $update(), $b = "unused") !return $a + " " + $b',
    'A -> B : $scope($b = $visible) $visible',
  );
  assert.equal(expand(authored), 'A -> B : Default New New');
});

test('carries physical default origins through continued declarations', () => {
  const authored = program(
    '!function $one($a, \\',
    '  $b=$a*2) !return $b',
    'A -> B : $one(4)',
  );
  assert.equal(expand(authored, { sourceName: 'continued.ink' }), 'A -> B : 8');
  const missing = authored.replace('$a*2', '$not_defined()');
  const result = preprocessText(missing, { sourceName: 'continued.ink' });
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(result.diagnostics[0].location, { file: 'continued.ink', line: 2, column: 6 });
  assert.equal(result.diagnostics[0].expansionTrace[0].line, 3);
});

test('uses the same bounded call depth for recursive defaults', () => {
  const result = preprocessText(program('!function $route($x = $route()) !return $x', 'A -> B : $route()'), {
    limits: { callDepth: 3 },
  });
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].message, 'Preprocessing call depth exceeded.');
  assert.equal(result.diagnostics[0].expansionTrace.length, 3);
});
