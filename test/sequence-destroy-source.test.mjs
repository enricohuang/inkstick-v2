import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate, validateModel } from '@inkstick/core';

const file = 'destroy.ink';
const compile = source => compileText(source, { sourceName: file });
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}
const example = await readFile(new URL('../examples/sequence-destroy-source.ink', import.meta.url), 'utf8');
const request = 'Desk -> Register: Record';

test('a compact destruction lowers and locates its participant', () => {
  const result = compile(`${request}\n  destroy Register`);
  const input = model(result);
  assert.deepEqual(input.events[1], { type: 'destroy', participant: 'Register' });
  assert.deepEqual(result.sourceMap['events.1.participant'], { file, line: 2, column: 11 });
  assert.equal(input.lifetimePolicy, undefined);
});

test('destroy closes nested executions before the next deactivate', () => {
  const source = `${request}\nactivate Register\nactivate Register\ndestroy Register\ndeactivate Register`;
  const result = compile(source);
  assert.deepEqual(model(result).events.map(event => event.type), ['message', 'activate', 'activate', 'destroy']);
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code), ['sequence-execution-noop']);
  assert.deepEqual(result.diagnostics[0].location, { file, line: 5, column: 1 });
  assert.ok(!validate(source).diagnostics.some(diagnostic => diagnostic.code === 'open-activation'));
});

test('a quoted destruction target reserves later authored aliases', () => {
  const input = model(compile(`${request}\ndestroy "Overflow bin"\nparticipant _participant_1`));
  assert.deepEqual(input.participants.find(participant => participant.id === '_participant_2'), {
    id: '_participant_2', label: 'Overflow bin', kind: 'participant',
  });
  assert.equal(input.events[1].participant, '_participant_2');
});

for (const [before, first] of [
  ['participant Register', 2],
  ['ref over Register : Review', 2],
  ['note over Register : Review', 2],
]) {
  test(`a source with ${before} requires a preceding interaction anchor`, () => {
    const result = compile(`${before}\n  destroy Register`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Source destruction needs a preceding interaction anchor.');
    assert.deepEqual(result.diagnostics[0].location, { file, line: first, column: 3 });
  });
}

test('an open combined fragment supplies an earlier interaction anchor', () => {
  const input = model(compile('participant Register\nopt Rejected\ndestroy Register\nend'));
  assert.deepEqual(input.events[0].operands[0].events, [{ type: 'destroy', participant: 'Register' }]);
});

test('a closing directive can supply a source anchor while leaving no execution event', () => {
  const result = compile('deactivate Register\ndestroy Register');
  assert.deepEqual(model(result).events, [{ type: 'destroy', participant: 'Register' }]);
  assert.equal(result.diagnostics[0].code, 'sequence-execution-noop');
});

for (const [statement, column, message] of [
  ['destroy', 8, 'Expected a participant ID or a double-quoted name.'],
  ['destroy Register #Blue', 18, 'Unexpected text "#Blue".'],
]) {
  test(`a destruction statement locates its error for ${statement}`, () => {
    const result = compile(`${request}\n${statement}`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column });
  });
}

test('destruction remains an ordered event after a logical page break', () => {
  const input = model(compile(`${request}\nnewpage Close\ndestroy Register`));
  assert.deepEqual(input.events.slice(1), [
    { type: 'page-break', title: 'Close' }, { type: 'destroy', participant: 'Register' },
  ]);
});

test('a surviving alternative retains the native conditional lifetime', () => {
  const source = `${request}\nopt Rejected\ndestroy Register\nend\nRegister -> Desk: Check again`;
  assert.equal(model(compile(source)).lifetimePolicy, undefined);
  assert.ok(validate(source).diagnostics.some(diagnostic => diagnostic.code === 'conditional-lifeline'));
});

test('a later use of the destroyed participant selects a recorded display lifetime', () => {
  const source = `${request}\ndestroy Register\n  Desk <- Register: Check again`;
  const result = compile(source);
  assert.equal(model(result).lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap.lifetimePolicy, { file, line: 3, column: 11 });
  const findings = validate(source);
  assert.ok(findings.ok);
  assert.ok(findings.diagnostics.some(diagnostic => diagnostic.code === 'destroyed-lifeline' && diagnostic.severity === 'warning'));
});

test('a repeated destruction uses display lifetime and locates the later target', () => {
  const result = compile(`${request}\ndestroy Register\ndestroy Register`);
  assert.equal(model(result).lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap.lifetimePolicy, { file, line: 3, column: 9 });
});

test('strict JSON still diagnoses an occurrence on a destroyed Lifeline as an error', () => {
  const input = model(compile(`${request}\ndestroy Register\nRegister -> Desk: Try again`));
  const { lifetimePolicy: ignored, ...strict } = input;
  const findings = validateModel(strict);
  assert.equal(findings.ok, false);
  assert.ok(findings.diagnostics.some(diagnostic => diagnostic.code === 'destroyed-lifeline' && diagnostic.severity === 'error'));
});

test('a destruction that closes an execution from outside the operand uses display order', () => {
  const result = compile(`${request}\nactivate Register\nopt Rejected\ndestroy Register\nend\ndeactivate Register`);
  assert.equal(model(result).executionOrder, 'display');
  assert.deepEqual(result.sourceMap.executionOrder, { file, line: 3, column: 1 });
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code), ['sequence-display-executions', 'sequence-execution-noop']);
});

for (const renderer of rendererNames) {
  test(`${renderer} closes the Lifeline and execution at the preceding message row`, async () => {
    const { layout, svg } = await render(example, { renderer });
    const marker = layout.destructions[0];
    assert.equal(marker.participant, 'Register');
    assert.equal(marker.y, layout.rows.at(-1).y);
    assert.equal(layout.lifelines.find(line => line.participant.id === 'Register').end, marker.y);
    assert.equal(layout.executions[0].end, marker.y);
    assert.match(svg, /data-sequence-destruction="Register"/);
  });
}
