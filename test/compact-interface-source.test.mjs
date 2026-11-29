import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/compact-interface-source.ink', import.meta.url), 'utf8');
function read(arrow, family = 'component') {
  const block = family === 'package' ? ' {}' : '';
  return compileText(`${family} Depot${block}\n${family} Ledger${block}\nDepot ${arrow} Ledger`);
}

test('source interface positions compose with outer glyphs on Component connectors', () => {
  const result = compileText(example);
  assert.ok(result.ok);
  assert.deepEqual(result.input.edges.map(edge => [edge.kind, edge.interfaces, edge.endNotation]), [
    ['connector', { source: 'assembly' }, undefined],
    ['connector', { middle: 'assembly-right' }, { source: 'square', target: 'encircled-plus' }],
    ['connector', { target: 'assembly' }, undefined],
  ]);
  assert.deepEqual(result.sourceMap['edges.1.interfaces'], { line: 8, column: 8 });
  assert.deepEqual(result.sourceMap['edges.1.endNotation'], { line: 8, column: 8 });
  assert.deepEqual(exportXmi(result.input).model.edges, result.input.edges);
});

test('all middle interface symbols retain their authored positions and count the shaft alone', () => {
  for (const [arrow, middle] of [
    ['--0--', 'provided'], ['--(0--', 'assembly-left'], ['--0)--', 'assembly-right'], ['--(0)--', 'assembly-both'],
  ]) {
    const result = read(arrow);
    assert.ok(result.ok, arrow);
    const edge = result.input.edges[0];
    assert.deepEqual(edge.interfaces, { middle });
    assert.deepEqual(edge.layout, { direction: 'down', priority: 'normal', length: 4 });
  }
  const painted = read('-[#red]0-');
  assert.ok(painted.ok);
  assert.deepEqual(painted.input.edges[0].style, { color: '#ff0000' });
  assert.deepEqual(painted.sourceMap['edges.0.style.color'], { line: 3, column: 9 });
});

test('Package and Object source keep view and instance identities with compact symbols', () => {
  const view = read('<-(0)->', 'package').input.edges[0];
  assert.deepEqual([view.from, view.to, view.kind, view.navigation], ['Depot', 'Ledger', 'view-connection', 'both']);
  assert.deepEqual(view.interfaces, { middle: 'assembly-both' });
  const object = read('--(', 'object');
  assert.ok(object.ok);
  assert.deepEqual(object.input.nodes.map(node => node.kind), ['object', 'object']);
  assert.equal(object.input.edges[0].kind, 'link');
  assert.deepEqual(object.input.edges[0].interfaces, { target: 'required' });
  const malformed = read('-00-');
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics[0].message, 'Malformed relationship decoration.');
  assert.deepEqual(malformed.diagnostics[0].location, { line: 3, column: 7 });
});

for (const renderer of rendererNames) {
  test(`${renderer} draws parsed interface gaps and keeps the two compound outer glyphs`, async () => {
    const drawing = await render(example, { renderer, metadata: false });
    assert.match(drawing.svg, /data-kind="connector" data-source-marker="square" data-target-marker="encircled-plus"/);
    assert.match(drawing.svg, /data-interface-edge="1" data-interface-position="middle" data-interface-kind="assembly-right"/);
    assert.equal(drawing.layout.interfaceGlyphs.length, 3);
  });
}
