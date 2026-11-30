import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, stateBoundaryOwners } from '@inkstick/core';

test('concurrent compact State bands keep endpoint identities across region boundaries', async () => {
  const source = await readFile(new URL('../examples/source-concurrent-state-regions.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const { nodes, edges } = result.input;
  const region = nodes.filter(node => node.kind === 'region');
  assert.equal(nodes[0].regionLayout, 'stacked');
  assert.deepEqual(region.map(node => node.parent), ['Station', 'Station']);
  assert.deepEqual(nodes.filter(node => node.kind === 'state').slice(1).map(node => [node.id, node.parent]), [
    ['Closed', region[0].id], ['Opening', region[0].id], ['Standby', region[1].id], ['Lit', region[1].id],
  ]);
  assert.deepEqual(edges.map(edge => [edge.from, edge.to]), [['Closed', 'Opening'], ['Standby', 'Lit'], ['Opening', 'Lit']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(result.input, { renderer });
    assert.equal(layout.separators[0].orientation, 'horizontal');
    assert.ok(svg.includes('data-state-region-separator="Station"'));
  }
});

test('the first separator fixes orientation and Regions keep distinct histories and pin owners', () => {
  const compiled = compileText([
    'state Station {', ' [H] --> Incoming', ' ||', ' state Pin <<inputPin>>', ' [H] --> Pin', ' --', ' state Ready', '}',
  ].join('\n'));
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.nodes[0].regionLayout, 'side-by-side');
  assert.deepEqual(compiled.sourceMap['nodes.0.regionLayout'], { line: 3, column: 2 });
  const histories = compiled.input.nodes.filter(node => node.kind === 'history');
  assert.equal(histories.length, 2);
  assert.notEqual(histories[0].parent, histories[1].parent);
  assert.equal(stateBoundaryOwners(compiled.input).get('Pin'), histories[1].parent);
  const duplicate = compileText('state Station {\n state Ready\n --\n state Ready\n}');
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.diagnostics[0].location, { line: 4, column: 8 });
});
