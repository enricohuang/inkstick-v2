import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/compact-symbol-shadows.json', import.meta.url), 'utf8'));
const shadowLayer = /<g data-shadow="true"[^>]*>[\s\S]*?<\/g>/g;

test('compact shadows preserve the original flow routes and independently painted contours', async () => {
  const without = structuredClone(input);
  for (const node of without.nodes) if (node.style) delete node.style.shadow;
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [{ svg, layout }, plain] = await Promise.all([
      render(input, { renderer, metadata: true }), render(without, { renderer, metadata: true }),
    ]);
    const layers = [...svg.matchAll(shadowLayer)].map(match => match[0]);
    assert.equal(layers.length, 3);
    assert.ok(layers.every(layer => layer.includes('pointer-events="none"') && layer.includes('aria-hidden="true"')));
    assert.match(layers[0], /translate\(6 6\).*fill="#000000"/s);
    assert.match(layers[1], /translate\(4 4\).*fill="none"/s);
    assert.match(layers[2], /translate\(7 7\).*fill="none".*fill="#000000"/s);
    assert.deepEqual(layout.edges.map(row => row.points), plain.layout.edges.map(row => row.points));
    assert.deepEqual(extractDiagramMetadata(svg).model, parseModel(input));
  }
});

test('authored shadow distances stay in the model when the drawing clamps to the measured footprint', async () => {
  const model = { version: 1, type: 'activity', nodes: [{ id: 'start', kind: 'initial', style: { shadow: 80 } }] };
  const output = await render(model);
  const size = Math.min(output.layout.nodes[0].width, output.layout.nodes[0].height);
  assert.ok(output.svg.includes(`data-shadow-distance="${size / 2}"`));
  assert.equal(output.layout.nodes[0].node.style.shadow, 80);
  const mark = output.layout.nodes[0];
  assert.ok(output.width >= mark.x + mark.width + size / 2);
  assert.ok(output.height >= mark.y + mark.height + size / 2);
});

test('zero clears a prior compact shadow and semantic relationships refuse the property', async () => {
  const withRule = {
    version: 1, type: 'activity',
    nodes: [{ id: 'start', kind: 'initial', style: { shadow: 0 } }, { id: 'end', kind: 'final' }],
    styleRules: [{ selector: { target: 'node', kind: 'initial' }, style: { shadow: 8 } }],
  };
  assert.doesNotMatch((await render(withRule)).svg, /data-shadow="true"/);
  assert.throws(() => parseModel({ ...withRule, edges: [{ from: 'start', to: 'end', kind: 'control-flow', style: { shadow: 2 } }] }),
    error => error.diagnostics.some(d => d.code === 'schema' && d.path === 'edges.0.style'));
});
