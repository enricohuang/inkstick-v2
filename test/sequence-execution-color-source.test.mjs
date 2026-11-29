import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'executions.ink';
const compile = source => compileText(source, { sourceName: file });
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}
const example = await readFile(new URL('../examples/sequence-execution-color-source.ink', import.meta.url), 'utf8');

for (const [token, background] of [
  ['#Pink', '#ffc0cb'], ['#DarkSalmon', '#e9967a'], ['#f', '#ffffff'], ['#ffa', '#ffffaa'],
  ['#FFBB00', '#FFBB00'], ['#ff1020aa', '#ff1020aa'], ['#transparent', '#00000000'],
]) {
  test(`lowers activation color ${token} to a located canonical fill`, () => {
    const source = `activate Register ${token}`;
    const result = compile(source);
    assert.deepEqual(model(result).events[0], {
      type: 'activate', participant: 'Register', style: { background, fill: 'solid' },
    });
    assert.deepEqual(result.sourceMap['events.0.style.background'], { file, line: 1, column: 19 });
  });
}

for (const [token, location, code, message] of [
  ['#red-blue', '#red-blue', 'text-syntax', 'This sequence fill does not accept source gradients in the pinned native grammar.'],
  ['#red-unknownStop', 'unknownStop', 'text-unsupported', 'Unknown gradient color unknownStop.'],
  ['#red-', '-', 'text-syntax', 'A gradient needs two color stops.'],
  ['#red-#blue', '#blue', 'text-syntax', 'Use one leading # and no spaces inside this gradient.'],
  ['#abcde', '#abcde', 'text-syntax', 'Unknown sequence fill color "#abcde".'],
  ['#red;line:blue', '#red;line', 'text-unsupported', 'Background color "#red;line" is not implemented.'],
  ['#red #blue', '#blue', 'text-syntax', 'Unexpected text "#blue".'],
]) {
  test(`reports the exact source location for activation color ${token}`, () => {
    const line = `  activate Register ${token}`;
    const result = compile(`participant Register\n${line}`);
    assert.equal(result.ok, false);
    const [issue] = result.diagnostics;
    assert.equal(issue.code, code);
    assert.equal(issue.message, message);
    assert.deepEqual(issue.location, { file, line: 2, column: line.indexOf(location) + 1 });
  });
}

test('a quoted activation target can be adjacent to its color clause', () => {
  const line = 'activate "Packing desk"#FFBBBB';
  const result = compile(line);
  const input = model(result);
  assert.deepEqual(input.participants, [{ id: '_participant_1', kind: 'participant', label: 'Packing desk' }]);
  assert.equal(input.events[0].style.background, '#FFBBBB');
  assert.deepEqual(result.sourceMap['events.0.style.background'], { file, line: 1, column: line.indexOf('#') + 1 });
});

test('an opening color inside a branch keeps the nested source path', () => {
  const source = 'participant Register\nopt Review\n  activate Register #LightBlue\n  deactivate Register\nend';
  const result = compile(source);
  assert.equal(model(result).events[0].operands[0].events[0].style.background, '#add8e6');
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.style.background'], { file, line: 3, column: 21 });
});

for (const renderer of rendererNames) {
  test(`${renderer} draws separately colored nested bars and preserves their source paint`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(layout.executions.map(span => [span.depth, span.style.background]), [
      [0, '#ffc0cb'], [1, '#e9967a'],
    ]);
    for (const fill of ['#ffc0cb', '#e9967a']) assert.ok(svg.includes(`fill="${fill}"`));
    const input = extractDiagramMetadata(svg).model;
    assert.deepEqual(input.events.filter(event => event.type === 'activate').map(event => event.style.background),
      ['#ffc0cb', '#e9967a']);
  });
}
