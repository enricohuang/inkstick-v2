import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-split.ink', import.meta.url), 'utf8');

test('compact splits preserve the two thin junctions and real branch edges', async () => {
  const model = parseText(example);
  const split = model.nodes.find(node => node.kind === 'split');
  const merge = model.nodes.find(node => node.kind === 'split-merge');
  const branches = model.nodes.filter(node => /load seal|signed manifest/.test(node.label)).map(node => node.id);
  assert.deepEqual(model.edges.filter(edge => edge.from === split.id).map(edge => edge.to), branches);
  assert.deepEqual(model.edges.filter(edge => edge.to === merge.id).map(edge => edge.from), branches);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.match(svg, /data-workflow-shape="split"/);
    assert.match(svg, /data-workflow-shape="split-merge"/);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('hidden paint and terminated arms survive mixed split and fork nesting', () => {
  const model = parseText(`start
split
-[hidden]->
:Check the seals;
stop
split again
fork
:Read intake;
fork again
:Confirm manifest;
end fork
end split
stop`);
  const split = model.nodes.find(node => node.kind === 'split');
  const merge = model.nodes.find(node => node.kind === 'split-merge');
  const join = model.nodes.find(node => node.kind === 'join');
  const outgoing = model.edges.filter(edge => edge.from === split.id);
  assert.deepEqual(outgoing.map(edge => edge.style?.hidden), [true, undefined]);
  assert.deepEqual(model.edges.filter(edge => edge.to === merge.id).map(edge => edge.from), [join.id]);
  const closed = parseText('start\nsplit\nstop\nsplit again\nend\nend split');
  assert.ok(closed.nodes.every(node => node.kind !== 'split-merge'));
});

test('split delimiters retain their physical source and distinguish unsupported specifications', () => {
  const result = compileText('start\n!include checks.ink', {
    sourceName: 'intake.ink',
    include: createMemoryIncludeResolver({ 'checks.ink': '  split\n:Inspect;\nsplit again\n:Sign;' }),
  });
  assert.ok(result.ok);
  assert.equal(result.diagnostics[0].code, 'text-implicit-close');
  assert.deepEqual(result.diagnostics[0].location, {
    line: 1, column: 3, file: 'checks.ink', expansionTrace: [{ line: 2, column: 1, file: 'intake.ink' }],
  });
  for (const [delimiter, code] of [['end fork', 'text-syntax'], ['end split {ready}', 'text-unsupported']]) {
    const invalid = compileText('start\nsplit\n:Inspect;\n  ' + delimiter);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].code, code);
    assert.deepEqual(invalid.diagnostics[0].location, { line: 4, column: 3 });
  }
});
