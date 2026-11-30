import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, stateBoundaryOwners, stateNotations, stateSymbol, stateSymbolDefinitions, validate } from '@inkstick/core';

test('display stencils preserve State and transition semantics and use measured glyph receptions', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/state-display-stencils.json', import.meta.url), 'utf8'));
  const result = validate(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual([...stateBoundaryOwners(result.diagram)], [['Request', 'Processing'], ['History', 'Processing']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.deepEqual(layout.edges.map(({ edge }) => edge), result.diagram.edges);
    const pin = layout.nodes.find(n => n.node.id === 'Request');
    const tip = layout.edges[0].points[0];
    const center = { x: pin.x + pin.width / 2, y: pin.y + 10 };
    assert.ok(Math.abs(Math.abs(tip.x - center.x) + Math.abs(tip.y - center.y) - 10) < 1e-7);
    for (const symbol of ['input-pin', 'sdl-receive', 'expansion-output'])
      assert.ok(svg.includes(`data-state-symbol="${symbol}"`));
    assert.equal(svg === (await render(source, { renderer })).svg, true);
  }
});

test('the State symbol builder and registry keep boundary ownership and display-only rows consistent', () => {
  const model = diagram('state').state('Ready')
    .stateSymbol('expansion-input', 'Pending', 'Requests', { parent: 'Ready', body: ['entry / read'] })
    .stateSymbol('entry-point', 'Open', 'Open').build();
  assert.equal(stateSymbol(model.nodes[1]), 'expansion-input');
  assert.equal(stateSymbol(model.nodes[2]), 'entry-point');
  assert.deepEqual(stateSymbolDefinitions['expansion-input'], { kind: 'state', source: 'expansionInput', boundary: true, side: 'west' });
  assert.ok(stateNotations.includes('sdl-receive'));
  assert.deepEqual(validate(model).diagnostics.map(issue => [issue.code, issue.severity]), [['state-symbol-body', 'warning']]);
  const free = validate({ type: 'state', nodes: [{ kind: 'state', id: 'Pending', stateNotation: 'input-pin' }] });
  assert.ok(free.diagnostics.some(issue => issue.code === 'state-symbol-owner'));
  const composite = validate({ ...model, nodes: [...model.nodes, { kind: 'state', id: 'Child', parent: 'Pending' }] });
  assert.ok(composite.diagnostics.some(issue => issue.code === 'state-symbol-container'));
});
