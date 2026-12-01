import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseModel, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/timing-track-source-appearance.ink', import.meta.url), 'utf8');

test('Timing declarations bind role names without losing track IDs or panel paint', async () => {
  const result = compileText(source);
  assert.equal(result.ok, true);
  const model = parseModel(result.input);
  assert.deepEqual(model.tracks.map(track => [track.id, track.styleClasses]), [
    ['Check', ['review']], ['Lamp', ['audit']], ['Sample', ['sampling']],
  ]);
  const line = source.split('\n')[1];
  assert.deepEqual(result.sourceMap['tracks.0.styleClasses.0'], { line: 2, column: line.indexOf('<<review>>') + 1 });
  assert.deepEqual(result.sourceMap['tracks.0.style.background'], { line: 2, column: line.indexOf('#lemonchiffon') + 1 });
  assert.equal(model.tracks[0].style.background, 'lemonchiffon');
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    assert.match(svg, /fill="#fffacd"/);
    assert.match(svg, />Inspecting<\/text>/);
  }
});

test('Timing presentation qualifiers occupy separate source tokens from quoted display', () => {
  const result = compileText('diagram timing\nrobust "Gate <<visible>>" as Ready<<one,two>><<other>>\n@0\n@6');
  assert.equal(result.ok, true);
  assert.equal(result.input.tracks[0].label, 'Gate <<visible>>');
  assert.deepEqual(result.input.tracks[0].styleClasses, ['one,two']);
  const [warning] = result.diagnostics;
  assert.equal(warning.code, 'timing-class-ignored');
  assert.equal(warning.location.line, 2);
});

test('Timing clock classes follow configuration and binary backgrounds get a located refusal', () => {
  for (const [statement, column] of [
    ['clock Ready <<review>> with period 2', 13],
    ['binary "Reading" as Ready #pink', 27],
  ]) {
    const result = compileText('diagram timing\n' + statement + '\n@0\n@8');
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column });
    assert.ok(result.diagnostics[0].hint);
  }
});
