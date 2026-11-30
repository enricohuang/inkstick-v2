import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-action-shapes.ink', import.meta.url), 'utf8');

test('classic qualified roundBox keeps its precedence over the global octagon', async () => {
  const model = parseText(sample);
  assert.deepEqual(model.nodes.filter(node => node.kind === 'action').map(({ id, activityShape }) => [id, activityShape]),
    [['check', 'octagon'], ['approve', undefined], ['record', 'octagon']]);
  assert.equal(model.nodes.filter(node => node.activityShape).length, 2);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.equal(layout.nodes.find(row => row.node.id === 'check').node.activityShape, 'octagon');
    assert.equal(layout.nodes.find(row => row.node.id === 'approve').node.activityShape, undefined);
  }
});

test('late and nested shapes use physical settings and the final retained stereotype', () => {
  const method = '(*) --> "Resolve dispatch" as work <<old>>\nwork <<CHECKED>> --> (*)\n!include view.ink';
  const rules = 'skinparam activity {\n  Shape roundBox\n  Shape<<checked>> octagon\n}';
  const result = compileText(method, { include: createMemoryIncludeResolver({ 'view.ink': rules }) });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = result.input.nodes.findIndex(node => node.id === 'work');
  assert.equal(result.input.nodes[index].activityShape, 'octagon');
  const { file, line, column } = result.sourceMap[`nodes.${index}.activityShape`];
  assert.deepEqual([file, line, column], ['view.ink', 3, 20]);
});

test('fallback and inactive shapes retain distinct source controls', () => {
  const malformed = compileText('skinparam activityShape\n(*) --> Work');
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics[0].location.column, 1);
  const classic = compileText('skinparam activityShape "octagon"\n(*) --> Work');
  assert.equal(classic.input.nodes[1].activityShape, undefined);
  assert.deepEqual(classic.diagnostics.map(d => [d.code, d.location.column]), [['text-style-noop', 25]]);
  const modern = compileText('skinparam activityShape octagon\nstart\n:Work;\nstop');
  assert.equal(modern.sourceActivityDialect, 'modern');
  assert.equal(modern.input.nodes[1].activityShape, undefined);
  assert.deepEqual(modern.diagnostics.map(d => [d.code, d.location.column]), [['text-style-noop', 25]]);
});
