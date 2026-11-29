import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportXmi, InterfaceFillSchema, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/compact-interface-fills.json', import.meta.url), 'utf8'));
function symbol(svg, edge, position) {
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  return Array.from(xml.getElementsByTagName('g')).find(group =>
    group.getAttribute('data-interface-edge') === edge && group.getAttribute('data-interface-position') === position);
}

for (const renderer of rendererNames) {
  test(`${renderer} paints each ball independently and keeps the socket's ordinary pen`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const receive = symbol(result.svg, 'receive', 'source');
    assert.match(receive.toString(), /fill="#75bfa6"/);
    const outlines = Array.from(receive.getElementsByTagName('path')).filter(path => path.getAttribute('stroke') !== 'none');
    assert.equal(outlines.length, 2);
    for (const outline of outlines) {
      assert.equal(outline.getAttribute('stroke'), '#346851');
      assert.equal(outline.getAttribute('stroke-width'), renderer === 'inkstick' ? '1.6' : '2');
      assert.ok(!outline.hasAttribute('stroke-dasharray'));
    }
    assert.match(symbol(result.svg, 'register', 'middle').toString(), /fill="url\(#inkstick-gradient-/);
    const bare = symbol(result.svg, 'file', 'source');
    assert.equal(bare.getElementsByTagName('path').length, 1);
    assert.equal(bare.getElementsByTagName('path')[0].getAttribute('fill'), 'none');
    assert.match(symbol(result.svg, 'file', 'target').toString(), /fill="url\(#inkstick-frame-pattern-/);

    const hatched = structuredClone(example);
    hatched.edges[2].interfaces.fills.target.fill = 'hachure';
    const hatchDrawing = await render(hatched, { renderer, metadata: false });
    const hatch = symbol(hatchDrawing.svg, 'file', 'target').getElementsByTagName('path')[1];
    assert.equal(hatch.getAttribute('stroke'), renderer === 'inkstick' ? '#a8aeb6' : '#a5a5a5');
  });
}

test('pattern seeds are deterministic and distinct from the ball perimeter', async () => {
  const model = { ...example, nodes: example.nodes.slice(2), edges: [example.edges[2]] };
  const one = await render(model, { metadata: false });
  const repeat = await render(model, { metadata: false });
  const another = await render({ ...model, seed: model.seed + 1 }, { metadata: false });
  const patternIn = svg => /url\(#(inkstick-frame-pattern-[a-z0-9]+)\)/.exec(svg)[1];
  assert.equal(patternIn(one.svg), patternIn(repeat.svg));
  assert.notEqual(patternIn(one.svg), patternIn(another.svg));
});

test('fill validation locates unused sockets and missing symbols and XMI retains authored fields', () => {
  const fill = InterfaceFillSchema.parse({ background: '#a6c75e', fill: 'cross-hatch' });
  const edge = { ...example.edges[0], interfaces: { target: 'required', fills: { target: fill } } };
  const warning = validateModel({ ...example, edges: [edge] });
  assert.equal(warning.ok, true);
  assert.deepEqual(warning.diagnostics.map(row => [row.code, row.path]),
    [['interface-fill-unused', 'edges.0.interfaces.fills.target']]);
  const missing = validateModel({ ...example, edges: [{ ...edge, interfaces: { middle: 'provided', fills: { target: fill } } }] });
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].code, 'interface-fill-target');
  assert.deepEqual(exportXmi(example).model.edges.map(edge => edge.interfaces), example.edges.map(edge => edge.interfaces));
});
