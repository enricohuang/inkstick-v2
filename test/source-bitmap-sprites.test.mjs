import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-bitmap-sprites.ink', import.meta.url), 'utf8');

test('compact sources capture bitmap snapshots and keep packed row origins', () => {
  const compiled = compileText(source);
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.input.type, 'sequence');
  assert.equal(compiled.input.textFormat, 'creole');
  assert.deepEqual(compiled.input.sprites.seal.pixels, ['012', '302', '130', '203']);
  assert.deepEqual(compiled.input.sprites.flag.pixels, ['FFF', '0F0']);
  assert.deepEqual(compiled.sourceMap['sprites.seal.pixels.0'], { line: 5, column: 3 });
  assert.deepEqual(compiled.sourceMap['sprites.seal.pixels.2'], { line: 5, column: 3 });
  assert.deepEqual(compiled.sourceMap['sprites.seal.pixels.3'], { line: 6, column: 3 });
});

test('members and document annotations retain a sprite-looking line as display text', () => {
  const classBody = compileText('class Bay {\n  sprite $draft example\n}');
  assert.ok(classBody.ok, JSON.stringify(classBody.diagnostics));
  assert.equal(classBody.input.sprites, undefined);
  const titled = compileText('title\nsprite $draft example\nend title\nStart -> Finish: ready');
  assert.ok(titled.ok, JSON.stringify(titled.diagnostics));
  assert.equal(titled.input.title, 'sprite $draft example');
  assert.equal(titled.input.sprites, undefined);
});

test('invalid pixels retain their physical cell, and a nominal 16-level size emits a warning', () => {
  const invalid = compileText('sprite $seal {\n  1x\n}\nclass Bay');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics[0].location, { line: 2, column: 4 });
  const inferred = compileText('sprite $seal [8x8/16] {\n  FA\n}\nclass Bay');
  assert.ok(inferred.ok, JSON.stringify(inferred.diagnostics));
  assert.equal(inferred.diagnostics[0].code, 'text-sprite-size-noop');
  assert.deepEqual([inferred.input.sprites.seal.width, inferred.input.sprites.seal.height], [2, 1]);
});

for (const renderer of rendererNames) {
  test(renderer + ' replays the declared bitmap snapshots through canonical JSON', async () => {
    const options = { renderer, metadata: false };
    const { svg } = await render(source, options);
    assert.match(svg, /data-sprite="seal"/);
    assert.match(svg, /data-sprite="flag"/);
    assert.equal(svg, (await render(parseDiagram(source), options)).svg);
  });
}
