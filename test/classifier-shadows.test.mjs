import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/classifier-shadows.json', import.meta.url), 'utf8'));
const shadows = /<g data-shadow="true"[^>]*>[\s\S]*?<\/g>\n/g;
const ownerGeometry = layout => ({
  nodes: layout.nodes.map(({ x, y, width, height }) => [x, y, width, height]),
  edges: layout.edges.map(({ edge, points }) => [edge.from, edge.to, edge.kind, points]),
});

test('classifier shadows keep original ink and routes and exclude template and caption paint', async () => {
  const model = parseModel(source);
  const without = { ...source, styleRules: undefined };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const bare = await render(without, { renderer });
    const styled = await render(model, { renderer });
    assert.deepEqual(ownerGeometry(styled.layout), ownerGeometry(bare.layout));
    const layers = [...styled.svg.matchAll(shadows)].map(m => m[0]);
    assert.equal(layers.length, 2);
    assert.equal(styled.svg.replace(shadows, ''), bare.svg);
    assert.ok(layers.every(layer => /opacity="0.18" pointer-events="none" aria-hidden="true"/.test(layer)));
    assert.ok(layers.every(layer => !/<text|data-template-owner|data-port-owner|<image|<a\b/.test(layer)));
    assert.match(layers[0], /fill="#000000"/);
    assert.match(layers[0], /<path d="[^"]* Q /);
    assert.match(layers[1], /fill="none"/);
    assert.match(layers[1], /<path d="[^"]* L /);
  }
});

test('a later source-ordered shape declaration can clear an element shadow', async () => {
  const input = { type: 'class', nodes: [{ id: 'Review', kind: 'class' }, { id: 'File', kind: 'class' }],
    styleRules: [
      { selector: { target: 'element', cascade: 'source-order' }, style: { shadow: 8 } },
      { selector: { target: 'node', id: 'Review', cascade: 'source-order' }, style: { shadow: 0 } },
    ] };
  const { svg, layout } = await render(input);
  assert.deepEqual(layout.nodes.map(({ node }) => node.style.shadow), [0, 8]);
  assert.equal([...svg.matchAll(shadows)].length, 1);
});

test('a large classifier shadow expands the export while retaining the authored distance', async () => {
  const model = parseModel({ type: 'class', nodes: [
    { id: 'Review', kind: 'class', attributes: ['entry: Receipt'], style: { shadow: 1e100 } },
  ] });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout, document } = await render(model, { renderer, metadata: true });
    const [owner] = layout.nodes;
    const distance = Math.min(owner.width, owner.height) / 2;
    assert.match(svg, new RegExp(`data-shadow-distance="${distance}"`));
    assert.ok(document.body.width >= owner.x + owner.width + distance + 2);
    assert.ok(document.body.height >= owner.y + owner.height + distance + 2);
    assert.equal(extractDiagramMetadata(svg).model.nodes[0].style.shadow, 1e100);
  }
});
