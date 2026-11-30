import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, render } from '@inkstick/core';

test('the first State marker selects the symbol without redefining aliased transition ends', async () => {
  const source = await readFile(new URL('../examples/source-named-state-markers.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes.map(({ id, kind, label }) => [id, kind, label]), [
    ['Begin', 'initial', undefined], ['Select', 'choice', ''], ['Inspect', 'state', undefined], ['Complete', 'final', undefined],
  ]);
  assert.equal(result.input.nodes[2].stereotype, 'Staff');
  assert.deepEqual(result.input.viewRules, [{ action: 'hide', area: 'stereotype', selector: { kind: 'id', value: 'Inspect' } }]);
  const [, inspected] = result.input.edges;
  assert.deepEqual([inspected.from, inspected.to, inspected.kind, inspected.guard, inspected.effect], [
    'Select', 'Inspect', 'transition', 'needs inspection', 'reserve station',
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(result.input, { renderer });
    assert.ok(svg.includes('data-node="Select" data-kind="choice"'));
    assert.equal(svg.includes('Staff'), false);
  }
});

test('State markers retain include origins and a later declaration can replace the visual role', async () => {
  const include = createMemoryIncludeResolver({ 'states.iuml': '\n  state Route as "Parcel route" <<history*>>' });
  const result = await compileTextAsync('!include states.iuml\nstate Monitor <<join>>\nRoute --> Monitor', { include });
  const [history, join] = result.input.nodes;
  assert.deepEqual([history.id, history.kind, history.label, join.kind], ['Route', 'deep-history', 'Parcel route', 'join']);
  const at = result.sourceMap['nodes.0.kind'];
  assert.deepEqual([at.file, at.line, at.column], ['states.iuml', 2, 3]);
  const captions = compileText('state P <<Start>> <<Reviewed>>\nstate Q <<Reviewed>> <<Start>>');
  assert.deepEqual(captions.input.nodes.map(n => [n.kind, n.stereotypes]), [
    ['initial', ['Start', 'Reviewed']], ['state', ['Reviewed', 'Start']],
  ]);
  const changed = compileText('state Stage <<choice>>\nstate Stage <<history>>');
  assert.equal(changed.input.nodes[0].kind, 'history');
  assert.equal(changed.input.nodes[0].label, undefined);
});
