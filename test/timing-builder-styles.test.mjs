import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

test('fluent styles use the same strict model across Timing builder methods', () => {
  const style = { background: 'wheat', text: { color: 'navy', size: 22 } };
  const fluent = diagram('timing', { duration: 20 }).track('Gate', 'Entry gate', ['Open', 'Closed'], 'Open', style)
    .change('Gate', 10, 'Closed', { text: { size: 18 } });
  const canonical = { type: 'timing', duration: 20, tracks: [{ id: 'Gate', label: 'Entry gate', states: ['Open', 'Closed'],
    initial: 'Open', style, changes: [{ at: 10, state: 'Closed', style: { text: { size: 18 } } }] }] };
  assert.deepEqual(fluent.build(), parseDiagram(canonical));
  const omitted = diagram('timing', { duration: 20 }).track('Gate', 'Entry gate', ['Open', 'Closed'], 'Open');
  assert.equal(omitted.build().tracks[0].style, undefined);
  assert.throws(() => omitted.change('Outside', 2, 'Unknown'), /Declare track "Outside"/);
});

test('the runnable Timing builder example styles a track and individual ribbon caption', async () => {
  const example = fileURLToPath(new URL('../examples/timing-builder-styles.mjs', import.meta.url));
  const model = JSON.parse(execFileSync(process.execPath, [example], { encoding: 'utf8' }));
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    assert.match(svg, /data-timing-panel="Door"/);
    assert.match(svg, /fill="#800080"[^>]*>Signed<\/text>/);
    assert.equal(layout.tracks[1].intervals[1].from, 10);
  }
});
