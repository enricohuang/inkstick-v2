import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { clockValueAt, parseModel, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/timing-clock-envelope-style.json', import.meta.url), 'utf8'));
const input = parseModel(source);

for (const renderer of rendererNames) test(renderer + ' measures the dense clock summary using the signal typography', async () => {
  const { layout, svg } = await render(input, { renderer });
  const carrier = layout.tracks[0];
  const summary = carrier.clockEnvelope;
  assert.equal(summary.from, 0.5);
  assert.equal(summary.caption.rows[0].appearance.style.color, '#174237');
  assert.ok(summary.caption.height > 23);
  assert.ok(carrier.stateY.low - carrier.stateY.high >= summary.caption.height);
  assert.match(svg, /data-clock-period="0.004" data-clock-pulse="0.001"/);
  assert.match(svg, /data-clock-offset="0.25" data-clock-envelope-from="0.5"/);
  assert.match(svg, /data-clock-starts-at="0.5"/);
  assert.match(svg, /font-size="23"[^>]*fill="#174237"/);
  assert.match(svg, /fill="#e3f5ef"/);
  assert.equal(clockValueAt(input.tracks[0], 0.125), 'low');
  assert.equal(clockValueAt(input.tracks[0], 0.5025), 'high');
});
