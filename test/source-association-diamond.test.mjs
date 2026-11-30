import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, diagram, exportXmi, parseText, render, validate } from '@inkstick/core';

test('association diamond source and builders preserve identity and exact side receptions', async () => {
  const source = await readFile(new URL('../examples/source-association-diamond.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  const junction = model.nodes.find(({ id }) => id === 'Junction');
  assert.deepEqual([junction.kind, junction.classifierSymbol, junction.label], ['association', 'diamond', 'Dispatch junction']);
  assert.deepEqual(model.edges[0], { from: 'Junction', to: 'Traceable', kind: 'realization', realizationType: 'generic' });
  const built = diagram('class').classifierSymbol('diamond', 'Junction', 'Dispatch junction').class('Parcel')
    .associate('Parcel', 'Junction').build();
  assert.deepEqual(built.nodes[0], junction);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const placed = layout.nodes.find(({ node }) => node.id === 'Junction');
    const { centerY, radius } = placed.compactSymbol;
    const center = { x: placed.x + placed.width / 2, y: placed.y + centerY };
    for (const edge of layout.edges.slice(1)) {
      const end = edge.points.at(-1);
      assert.ok(Math.abs(Math.abs(end.x - center.x) + Math.abs(end.y - center.y) - radius) < 1e-7);
    }
    assert.equal(svg.includes('>Dispatch junction</text>'), false);
  }
  assert.equal(exportXmi(model).xml.includes('<UML:Abstraction '), true);
});

test('the short symbol names a diamond and prevents conflicting or member-bearing declarations', () => {
  assert.equal(parseText('<> Junction').nodes[0].classifierSymbol, 'diamond');
  const expanded = compileText('<> Junction implements Contract');
  assert.equal(expanded.ok, false);
  assert.deepEqual(expanded.diagnostics[0].location, { line: 1, column: 4 });
  const earlier = compileText('class Parcel\nParcel -- Junction\ndiamond Junction');
  assert.equal(earlier.ok, false);
  assert.deepEqual(earlier.diagnostics[0].location, { line: 3, column: 9 });
  const decoration = compileText('diamond Junction <<Flagged>> #red');
  assert.equal(decoration.ok, true);
  assert.deepEqual(decoration.diagnostics.map(d => d.code), ['text-notation-noop']);
  assert.equal(decoration.input.nodes[0].stereotype, undefined);
  assert.equal(validate({ type: 'class', nodes: [{ id: 'Junction', kind: 'association', classifierSymbol: 'diamond', body: ['body'] }] }).ok, false);
});
