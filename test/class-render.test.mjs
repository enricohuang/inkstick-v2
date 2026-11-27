import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getRenderingBackend, render, renderSvg } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/class.json', import.meta.url), 'utf8'));

test('the Class route touches the specific and general endpoints in semantic order', async () => {
  for (const direction of ['down', 'up', 'left', 'right']) {
    const source = { ...input, edges: [{ ...input.edges[0], layout: { direction } }] };
    const { layout, svg } = await render(source);
    const [article, entry] = layout.nodes;
    const [route] = layout.edges;
    assert.equal(route.edge.from, 'Article');
    assert.equal(route.edge.to, 'Entry');
    const start = {
      down: article.y + article.height, up: article.y,
      left: article.x, right: article.x + article.width,
    };
    const end = {
      down: entry.y, up: entry.y + entry.height,
      left: entry.x + entry.width, right: entry.x,
    };
    const axis = ['down', 'up'].includes(direction) ? 'y' : 'x';
    assert.equal(route.points[0][axis], start[direction]);
    assert.equal(route.points.at(-1)[axis], end[direction]);
    assert.match(svg, /data-target-marker="triangle"/);
  }
});

test('the bundled font is used for box measurement and embedded in the SVG', async () => {
  const source = { ...input, nodes: [{ ...input.nodes[0], label: 'Repository <Article> & \"Entry\" Weekly Library Edition' }, input.nodes[1]] };
  const { layout, svg } = await render(source);
  const font = getRenderingBackend().text;
  const { header, width } = layout.nodes[0];
  assert.equal(width, Math.max(192, ...header.map(line => font.measure(line.text) + 40)));
  assert.ok(svg.includes(font.embeddedFont));
  assert.match(svg, /&lt;Article&gt; &amp; &quot;Entry&quot;/);
});

test('fixed inputs produce byte-stable SVG and a different seed changes the strokes', async () => {
  const { width, height } = await render(input);
  assert.deepEqual([width, height], [288, 436]);
  const first = await renderSvg(input);
  assert.equal(first, await renderSvg(input));
  assert.notEqual(first, await renderSvg({ ...input, seed: 71 }));
});
