import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseModel, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-colored-workflow-notes.ink', import.meta.url), 'utf8');
const workflow = header => 'start\n:Review;\n' + header + '\nstop';
const findNote = model => model.nodes.find(row => row.kind === 'note');

test('source note paint and its first presentation identity survive canonical round trips', async () => {
  const input = parseText(example);
  const [intake, archive] = input.nodes.filter(row => row.kind === 'note');
  assert.deepEqual(intake.styleClasses, ['intake']);
  assert.equal(intake.stereotype, undefined);
  assert.deepEqual(intake.style, { background: 'lightblue', color: '#000080', fill: 'solid', text: { color: '#000080' } });
  assert.equal(archive.style.background, 'pink');
  assert.equal(archive.style.line, undefined);
  assert.deepEqual(archive.styleClasses, ['archive']);
  assert.equal(archive.attachment.floating, true);
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(input))), input);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer });
    assert.ok(svg.includes('#000080'));
    assert.ok(svg.includes('#ffc0cb'));
  }
});

test('literal qualifier punctuation stays outside captions and only the first qualifier applies', () => {
  const source = workflow('  note right <<a:b>><<ignored>> #aqua\n    class Evidence\n    !pragma teoz true\n  end note');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const model = parseText(source);
  const note = findNote(model), index = model.nodes.indexOf(note);
  assert.deepEqual(note.styleClasses, ['a:b']);
  assert.equal(note.label, 'class Evidence\n!pragma teoz true');
  const path = `nodes.${index}`;
  assert.equal(result.sourceMap[path + '.styleClasses.0'].column, 14);
  assert.equal(result.sourceMap[path + '.label.$display.1'].line, 5);
  assert.equal(result.diagnostics[0].code, 'text-note-qualifier-noop');
  assert.equal(result.diagnostics[0].location.column, 21);
});

test('inline and multiline decoration order is diagnosed at the authored paint', () => {
  for (const [header, column] of [
    ['note right <<review>> #aqua: Test', 23],
    ['note right #aqua <<review>>\nTest\nend note', 12],
    ['note right #pink;line:blue: Test', 12],
  ]) {
    const result = compileText(workflow(header));
    assert.equal(result.ok, false, header);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].location.column, column);
  }
});
