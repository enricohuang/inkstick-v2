import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, compileText, parseModel, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/timing-note-source-classes.ink', import.meta.url), 'utf8');

test('compact Timing notes keep a hidden class and the measured anchor', async () => {
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const view = applyStyleRules(parseModel(compiled.input));
  assert.deepEqual(view.notes.map(note => [note.track, note.at, note.styleClasses, note.style?.background]), [
    ['Valve', 4, ['review'], '#f6edd2'], ['Valve', 4, undefined, undefined],
  ]);
  assert.deepEqual(compiled.sourceMap['notes.0.styleClasses.0'], { line: 17, column: 19 });
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /fill="#f6edd2"/);
    assert.match(svg, /fill="#534622"[^>]*>Confirm the gauge<\/text>/);
    assert.match(svg, />Operator log<\/text>/);
  }
});

test('a decorated note block can contain command-like text and retains one literal qualifier', () => {
  const input = 'concise Signal\n@0\nSignal is Idle\n@4\nnote top of Signal <<north, review>> <<spare>>\n@7 is a printed caption\nend note\n@8';
  const result = compileText(input);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.notes[0], {
    track: 'Signal', at: 4, position: 'top', label: '@7 is a printed caption', styleClasses: ['north, review'],
  });
  assert.equal(result.diagnostics[0].code, 'timing-class-ignored');
  assert.ok(result.diagnostics[0].hint);
});

test('Timing note failures keep the physical paint or qualifier location', () => {
  const input = 'concise Signal\n@0\nSignal is Idle\n';
  const empty = compileText(input + 'note top of Signal <<>> : Sample\n@8');
  assert.equal(empty.ok, false);
  assert.deepEqual(empty.diagnostics[0].location, { line: 4, column: 20 });
  const colored = compileText(input + 'note top of Signal <<audit>> #teal : Sample\n@8');
  assert.equal(colored.ok, false);
  assert.equal(colored.diagnostics[0].location.column, 30);
  assert.equal(colored.sourceMap['notes.0.styleClasses.0'].column, 20);
});
