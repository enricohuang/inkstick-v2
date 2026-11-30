import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { extractDiagramMetadata, render } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-swimlane-paint.json', import.meta.url), 'utf8'));
const geometry = ({ nodes, edges }) => ({ nodes: nodes.map(row => [row.node.id, row.x, row.y, row.width, row.height]),
  edges: edges.map(row => [row.edge.from, row.edge.to, row.points]) });

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} paints four lane gradient axes without changing measured flows`, async () => {
    const white = await render({ ...example, nodes: example.nodes.map(node => ({ ...node, style: undefined })) }, { renderer });
    for (const direction of ['horizontal', 'vertical', 'diagonal-down', 'diagonal-up']) {
      const input = { ...example, nodes: example.nodes.map(node => node.id === 'receiving' ? { ...node,
        style: { background: { kind: 'linear-gradient', from: '#ff0000', to: '#0000ff', direction }, fill: 'solid' } } : node) };
      const { svg, layout, document } = await render(input, { renderer, metadata: true });
      const lane = layout.nodes.find(node => node.node.id === 'receiving');
      const image = new Resvg(svg).render();
      const red = (x, y) => image.pixels[(Math.round(y + document.body.y) * image.width + Math.round(x + document.body.x)) * 4];
      const left = lane.x + 11, right = lane.x + lane.width - 11;
      const top = lane.y + 11, bottom = lane.y + lane.height - 11;
      const pairs = { horizontal: [red(left, top), red(right, top)], vertical: [red(left, top), red(left, bottom)],
        'diagonal-down': [red(left, top), red(right, bottom)], 'diagonal-up': [red(left, bottom), red(right, top)] };
      assert.ok(pairs[direction][0] > pairs[direction][1] + 140, direction);
      assert.deepEqual(geometry(layout), geometry(white.layout));
      assert.equal(extractDiagramMetadata(svg).model.nodes[0].style.background.direction, direction);
    }
  });
}

test('lane hatch ink honors the seed and the sole virtual owner suppresses the fill', async () => {
  const first = await render(example);
  assert.match(first.svg, /<pattern /);
  assert.equal(first.svg, (await render(example)).svg);
  assert.notEqual(first.svg, (await render({ ...example, seed: 38 })).svg);
  const single = { ...example, swimlanes: ['receiving'], layoutOptions: { swimlaneFrames: 'multiple' },
    nodes: example.nodes.filter(node => node.id !== 'security').map(node => node.parent === 'security' ? { ...node, parent: 'receiving' } : node) };
  const { svg } = await render(single);
  assert.ok(!svg.includes('<linearGradient '));
  assert.ok(!svg.includes('data-node="receiving"'));
});
