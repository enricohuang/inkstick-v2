import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, validate } from '@inkstick/core';
import { memberRowBand } from '../dist/render/members.js';

test('member selections reach actual field and operation rows in both drawing styles', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/member-relationship-receptions.json', import.meta.url), 'utf8'));
  const before = JSON.stringify(model);
  for (const renderer of ['inkstick', 'excalidraw']) for (const direction of ['right', 'left', 'down', 'up']) {
    const { layout, svg } = await render({ ...model, direction }, { renderer });
    for (const [index, { edge, points }] of layout.edges.entries()) {
      for (const end of ['from', 'to']) {
        const node = layout.nodes.find(({ node }) => node.id === edge[end]);
        const band = memberRowBand(node, index === 0 ? 'attributes.0' : 'operations.0');
        const point = end === 'from' ? points[0] : points.at(-1);
        assert.equal(point.y, node.y + band.top + band.height / 2);
        assert.ok(point.x === node.x || point.x === node.x + node.width);
        assert.equal(node.ports.length, 0);
      }
      for (const [i, point] of points.slice(1).entries())
        assert.ok(point.x === points[i].x || point.y === points[i].y, JSON.stringify(points));
    }
    assert.match(svg, /Order::id.*Invoice::orderId/);
  }
  const carrier = exportXmi(model, { dialect: 'argo' });
  assert.deepEqual(carrier.model.edges.map(edge => [edge.from, edge.to]), [['Order', 'Invoice'], ['Order', 'Invoice']]);
  assert.equal(JSON.stringify(model), before);
});

test('member arrows select a later visible match and separate two ends on one row', async () => {
  const model = diagram('class', {
    viewRules: [{ area: 'attributes', action: 'hide', selector: { kind: 'all' }, visibility: 'private' }],
  }).class('Dispatch', 'Dispatch', { attributes: ['- code', '+ codeText'] })
    .connect('Dispatch', 'Dispatch', 'directed-association', { fromMember: 'code', toMember: 'code', layout: { direction: 'left' } })
    .build();
  const { layout } = await render(model);
  const [node] = layout.nodes;
  const { points } = layout.edges[0];
  const band = memberRowBand(node, 'attributes.1'), origin = node.y + band.top;
  assert.ok(points[0].y > origin && points.at(-1).y < origin + band.height);
  assert.equal(points[0].x, node.x);
  assert.equal(points.at(-1).x, node.x);
  assert.notDeepEqual(points[0], points.at(-1));
  assert.ok(points.some(point => point.x <= node.x - 24));
  assert.ok(validate({ ...model, edges: [{ ...model.edges[0], fromMember: 'CODE' }] })
    .diagnostics.some(item => item.code === 'member-endpoint-reference'));
});
