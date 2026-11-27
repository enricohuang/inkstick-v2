import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, renderSvg } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/sequence.json', import.meta.url), 'utf8'));

test('Sequence uses measured columns and paints message heads at the receive end', async () => {
  const { layout, svg, width, height } = await render(input);
  assert.deepEqual([width, height], [452, 396]);
  assert.deepEqual(layout.lifelines.map(line => [line.participant.id, line.x]), [['Reader', 129], ['Library', 323]]);
  assert.deepEqual(layout.rows.map(({ event, y }) => [event.from, event.to, y]), [
    ['Reader', 'Library', 150], ['Library', 'Reader', 222],
  ]);
  assert.match(svg, /data-message="0" data-kind="sync" data-target-marker="triangle-filled"/);
  assert.match(svg, /data-message="1" data-kind="reply" data-target-marker="open"[^]*?stroke-dasharray="6 5"/);
});

test('Sequence caption geometry reserves numbered and loop labels', async () => {
  const source = diagram('sequence', { numbering: true })
    .participant('Reader').participant('Library')
    .message('Reader', 'Reader', 'index', { kind: 'async' })
    .message('Reader', 'Library', 'look up an entry by its identifier');
  const { layout, svg } = await render(source);
  assert.deepEqual(layout.rows.map(({ number, lines }) => [number, lines]), [
    [1, ['1. index']], [2, ['2. look up an entry by its identifier']],
  ]);
  assert.equal(layout.rows[1].y - layout.rows[0].y, 100);
  assert.match(svg, /data-kind="async" data-target-marker="open"/);
});

test('Sequence uses the deterministic seed across equivalent SDK and JSON authoring', async () => {
  const builder = diagram('sequence').participant('Reader').participant('Library')
    .message('Reader', 'Library', 'lookup')
    .message('Library', 'Reader', 'found', { kind: 'reply' });
  const svg = await renderSvg(builder);
  assert.equal(svg, await renderSvg(input));
  assert.notEqual(svg, await renderSvg({ ...input, seed: 41 }));
});
