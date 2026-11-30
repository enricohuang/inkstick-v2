import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { render } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-frame-corners-and-shadows.json', import.meta.url), 'utf8'));
const shadowOffsets = svg => Array.from(svg.matchAll(/data-shadow-distance="([^"]+)"/g), match => Number(match[1]));

test('the measured frame or reference outline clips its fills and tab in both styles', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer });
    const clips = Array.from(svg.matchAll(/<clipPath id="([^"]+)"><path d="([^"]+)"/g));
    assert.equal(clips.length, 2);
    assert.ok(clips.some(match => / Q /.test(match[2])));
    assert.ok(clips.some(match => / L /.test(match[2])));
    assert.ok(clips.every(match => svg.includes(`clip-path="url(#${match[1]})"`)));
    assert.deepEqual(shadowOffsets(svg), [6, 5]);
    assert.deepEqual(layout.rows.map(row => [row.event.from, row.event.to]), [['Desk', 'Locker'], ['Locker', 'Desk']]);
  }
});

test('large frame shadows fit the document while keeping the authored distance', async () => {
  const [fragment, reference] = sample.events;
  const model = { ...sample, events: [{ ...fragment, style: { ...fragment.style, shadow: 10000 } }, reference] };
  const { svg, layout, document } = await render(model);
  const owner = layout.frames[0];
  const actual = Math.min(owner.width, owner.height) / 2;
  assert.equal(shadowOffsets(svg)[0], actual);
  assert.equal(owner.style.shadow, 10000);
  assert.ok(document.body.width >= owner.x + owner.width + actual);
  assert.ok(document.body.height >= owner.y + owner.height + actual);
});

test('a transparent, zero-width body has no passive silhouette', async () => {
  const [fragment, reference] = sample.events;
  const operands = fragment.operands.map(({ style: _style, ...operand }) => operand);
  const model = { ...sample, events: [{ ...fragment, operands,
    style: { fill: 'none', width: 0, cornerRadius: 12, shadow: 6 },
  }, reference] };
  assert.deepEqual(shadowOffsets((await render(model)).svg), [5]);
});
