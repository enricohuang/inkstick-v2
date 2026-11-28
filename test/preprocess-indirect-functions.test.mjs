import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '../dist/index.js';

const program = (...rows) => rows.join('\n');
const text = (source, options) => {
  const parsed = preprocessText(source, options);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  return parsed.value.source;
};
const declaration = '!function $score($score, $factor=2) !return $score * $factor';

test('invokes a user function using a computed exact name', () => {
  const authored = program(
    declaration,
    '!$chosen = %dollar() + "score"',
    'A -> B : %call_user_func($chosen, 6) %call_user_func("$score", 6, 3)',
  );
  assert.equal(text(authored), 'A -> B : 12 18');
});

test('dispatches reflective calls through overloads and trailing defaults', () => {
  const authored = program(
    declaration,
    '!function $score($value) !return $value + 1',
    'A -> B : %call_user_func("$score", 6) %call_user_func("$score", 6, 3)',
  );
  assert.equal(text(authored), 'A -> B : 7 18');
});

test('evaluates reflective arguments in source order before positional binding', () => {
  const reused = program(
    '!function $pair($a, $b) !return $a + " " + $b',
    'A -> B : %call_user_func("$pair", %random(0,50), %random(0,50)) %random(0,50)',
  );
  const source = 'A -> B : %random(0,50) %random(0,50) %random(0,50)';
  assert.equal(text(reused), text(source));
  const invalid = preprocessText(program(
    '!function $pair($a, $b) !return $a + $b',
    'A -> B : %call_user_func("$pair", $a=1, $b=2)',
  ));
  assert.equal(invalid.diagnostics[0].message, 'Builtin calls do not take keyword arguments.');
});

test('reports unknown dynamic names and arity separately from direct call admission', () => {
  for (const [call, name] of [
    ['%call_user_func()', ''],
    ['%call_user_func("$missing")', '$missing'],
    ['%call_user_func("%true")', '%true'],
    ['%call_user_func("$score", 1, 2, 3)', '$score'],
  ]) {
    const result = preprocessText(program(declaration, `A -> B: ${call}`), { sourceName: 'effects.ink' });
    const row = result.diagnostics[0];
    assert.equal(row.code, 'text-syntax');
    assert.equal(row.message, `No matching ${name} signature for these arguments.`);
    assert.deepEqual(row.location, { file: 'effects.ink', line: 2, column: 9 });
  }
});

test('writes the global chosen by a source expression and returns empty text', () => {
  const authored = program(
    '!$name = "$state"',
    '!$state = "Before"',
    'A -> B : %set_variable_value($name, "After") [$state]',
  );
  assert.equal(text(authored), 'A -> B :  [After]');
});

test('preserves a local shadow while setting the corresponding global', () => {
  const authored = program(
    '!$slot=3',
    '!function $store($slot)',
    '!$ignored=%set_variable_value("$slot",7)',
    '!return $slot',
    '!endfunction',
    'A -> B : %call_user_func("$store",2) %get_variable_value("$slot")',
  );
  assert.equal(text(authored), 'A -> B : 2 7');
});

test('preserves ordered JSON and exact integers across a dynamic write and read', () => {
  const authored = program(
    '!$ignored=%set_variable_value("$doc",{"stage":"queued","stage":"ready","id":90071992547409937})',
    '!function $receive($record) !return $record',
    'A -> B : %call_user_func("$receive",%get_variable_value("$doc")).stage $doc.id %size($doc)',
  );
  assert.equal(text(authored), 'A -> B : ready 90071992547409937 3');
});

test('sets a bare global name and includes reflective builtins in discovery', () => {
  const authored = program(
    '!$ignored=%set_variable_value("stage", "Review")',
    'A -> B : stage %function_exists("%call_user_func") %function_exists("%set_variable_value")',
  );
  assert.equal(text(authored), 'A -> B : Review 1 1');
});

test('locates invalid computed variable names and write arity', () => {
  for (const [call, message] of [
    ['%set_variable_value("",1)', 'Invalid variable name.'],
    ['%set_variable_value("office-room",1)', 'Invalid variable name.'],
    ['%set_variable_value("$office")', 'Invalid argument count for %set_variable_value.'],
  ]) {
    const result = preprocessText(`A -> B : ${call}`, { sourceName: 'variables.ink' });
    const diagnostic = result.diagnostics[0];
    assert.equal(diagnostic.message, message);
    assert.deepEqual(diagnostic.location, { file: 'variables.ink', line: 1, column: 10 });
  }
});

test('does not replay asynchronous arguments for dynamic return and transfer', async () => {
  const include = createMemoryIncludeResolver({
    'calls.ink': '!function $join($a, $b=%load_json("calldata.json").suffix) !return $a + $b',
    'literal.json': '{"prefix":"Gate-"}',
    'calldata.json': '{"suffix":"open"}',
  });
  const source = program(
    '!include calls.ink',
    '!$updated=%set_variable_value("$result",%call_user_func("$join",%load_json("literal.json").prefix))',
    'A -> B : $result',
  );
  const effects = [];
  const result = await preprocessTextAsync(source, { include: async request => {
    effects.push(request.target);
    return include(request);
  } });
  assert.deepEqual(result, preprocessText(source, { include }));
  assert.deepEqual(effects, ['calls.ink', 'literal.json', 'calldata.json']);
  assert.equal(result.value.source, 'A -> B : Gate-open');
});
