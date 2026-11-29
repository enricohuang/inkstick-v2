import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/stack-description-source.ink', import.meta.url), 'utf8');

test('Stack groups its contents and keeps written graphical ends', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Tray', 'group', undefined, 'stack'], ['Receipt', 'group', 'Tray', 'file'],
    ['Manifest', 'artifact', undefined, 'artifact'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.descriptionShape'], { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.0.label'], { line: 2, column: 7 });
  assert.equal(result.input.edges[0].kind, 'view-connection');
  assert.equal(exportXmi(result.input).relationshipCount, 0);
});

for (const renderer of rendererNames) {
  test(`${renderer} attaches Stack links to the opening's side walls`, async () => {
    for (const direction of ['left', 'right']) {
      const model = diagram('package').description('stack', 'tray', 'Approved batches').package('archive')
        .viewConnect('tray', 'archive', { navigation: 'target', layout: { direction } }).build();
      const { nodes, edges } = await layoutGraph(model, { renderer });
      const tray = nodes[0], [tip, next] = edges[0].points;
      const expected = direction === 'left' ? 14 : tray.width - 14;
      assert.ok(Math.abs(tip.x - tray.x - expected) < 0.001);
      assert.equal(tip.y, next.y);
    }
  });

  test(`${renderer} renders an open Stack with a measured child caption`, async () => {
    const { svg, layout } = await render(example, { renderer });
    assert.match(svg, /data-description-stack="true"/);
    assert.match(svg, /Dispatch receipt/);
    const [tray, receipt] = layout.nodes;
    assert.ok(receipt.y > tray.y + tray.headerHeight);
  });
}
