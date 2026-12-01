import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/sequence-parallel-frame-peers.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' aligns disjoint frames and clears both before the next message', async () => {
  const { layout, diagnostics, svg } = await render(source, { renderer });
  const [group, fragment] = layout.frames;
  assert.equal(group.y, fragment.y);
  assert.ok(group.x + group.width < fragment.x);
  assert.ok(layout.rows.at(-1).y > Math.max(group.y + group.height, fragment.y + fragment.height));
  assert.equal(fragment.operator, 'opt');
  assert.deepEqual(diagnostics, []);
  assert.match(svg, /Manifest complete/);
});

test('overlapping peers stack while a later disjoint frame keeps the original top', async () => {
  const sample = diagram('sequence').participant('A').participant('B').participant('C').participant('D')
    .group('First', frame => frame.message('A', 'B', 'Reserve'))
    .group('Second', frame => frame.message('B', 'A', 'Confirm'), { parallel: true, style: { shadow: 10, width: 4 } })
    .group('Third', frame => frame.message('C', 'D', 'Record'), { parallel: true })
    .message('A', 'D', 'Forward').build();
  const { layout, diagnostics } = await render(sample);
  const [first, overlap, separate] = layout.frames;
  assert.ok(overlap.y > first.y + first.height);
  assert.equal(separate.y, first.y);
  assert.ok(layout.rows.at(-1).y > overlap.y + overlap.height);
  assert.deepEqual(diagnostics.map(row => [row.code, row.path]), [['sequence-parallel-frame-overlap','events.1.parallel']]);
});

test('packed nested frames stay inside their owning peer', async () => {
  const model = structuredClone(source);
  const group = model.events[0];
  group.events = [{ type: 'group', label: 'Ask the desk', events: group.events }];
  const { layout } = await render(model);
  const [outer, inner, peer] = layout.frames;
  assert.ok(inner.x > outer.x && inner.x + inner.width < outer.x + outer.width);
  assert.ok(inner.y > outer.y && inner.y + inner.height < outer.y + outer.height);
  assert.equal(peer.y, outer.y);
});
