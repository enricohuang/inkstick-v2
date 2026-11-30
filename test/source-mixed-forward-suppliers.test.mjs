import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('a forward opaque supplier keeps its initial Class factory and accepts the display caption', async () => {
  const source = await readFile(new URL('../examples/source-mixed-forward-suppliers.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.nodes.map(({ id, kind, label }) => [id, kind, label]), [
    ['Poller', 'class', undefined], ['Channel', 'class', 'Draft channel'],
    ['LiveChannel', 'component', undefined], ['Writer', 'class', undefined],
  ]);
  assert.deepEqual(compiled.input.edges.map(({ from, to, realizationType }) => [from, to, realizationType]), [
    ['Poller', 'Channel', 'generic'], ['Writer', 'LiveChannel', 'generic'],
  ]);
  assert.deepEqual(compiled.diagnostics.map(row => [row.code, row.location.line]), [['text-notation-noop', 4]]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(compiled.input, { renderer });
    assert.ok(svg.includes('data-node="Channel" data-kind="class"'));
    assert.ok(svg.includes('>Draft channel</text>'));
  }
});

test('a compatible classifier remains extensible and incompatible glyphs are located errors', () => {
  const compatible = compileText('allowmixing\nclass Producer implements Contract\ninterface Contract');
  assert.equal(compatible.input.nodes[1].kind, 'interface');
  assert.equal(compatible.input.edges[0].realizationType, 'interface');
  assert.deepEqual(compatible.diagnostics, []);
  for (const [type, column] of [['object', 8], ['diamond', 9], ['circle', 8]]) {
    const incompatible = compileText('allowmixing\nclass Producer implements Contract\n' + type + ' Contract');
    assert.equal(incompatible.ok, false);
    assert.equal(incompatible.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(incompatible.diagnostics[0].location, { line: 3, column });
  }
});
