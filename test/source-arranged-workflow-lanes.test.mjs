import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-arranged-workflow-lanes.ink', import.meta.url), 'utf8');

test('compact lanes retain alias identity, nested ownership and cross-lane control flows', async () => {
  const model = parseText(example);
  const [receiving, security] = model.swimlanes.map(id => model.nodes.find(node => node.id === id));
  assert.deepEqual([receiving.label, security.label], ['Receiving desk', 'Security desk']);
  assert.equal(receiving.style.background.direction, 'horizontal');
  const node = label => model.nodes.find(node => node.label === label);
  const read = node('Read the delivery record');
  const check = node('Confirm the numbered seal');
  const file = node('File the transfer receipt');
  assert.equal(node('Seal inspection').parent, security.id);
  assert.equal(check.parent, node('Seal inspection').id);
  assert.equal(read.parent, receiving.id);
  assert.equal(file.parent, receiving.id);
  assert.ok(model.edges.some(edge => edge.from === read.id && edge.to === check.id));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.equal([...svg.matchAll(/data-lane-axis="column"/g)].length, 2);
    assert.match(svg, /<linearGradient /);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('one alias stays virtual while a second empty lane keeps its heading', async () => {
  const source = 'diagram flowchart\n|intake| Intake desk\nstart\n:Open the file;\n|intake| Inbound desk\nstop';
  const model = parseText(source);
  assert.equal(model.type, 'flowchart');
  assert.equal(model.swimlanes.length, 1);
  assert.equal(model.nodes[0].label, 'Inbound desk');
  assert.equal(model.layoutOptions.swimlaneFrames, 'multiple');
  const hidden = await render(source);
  assert.ok(!hidden.svg.includes('data-lane-axis'));
  const shown = await render(source + '\n|unused| Review desk');
  assert.equal([...shown.svg.matchAll(/data-lane-axis="column"/g)].length, 2);
  assert.ok(shown.svg.includes('Review desk'));
});

test('lane paint and errors keep their physical origins', () => {
  const options = { sourceName: 'review.ink', include: createMemoryIncludeResolver({
    'lanes.ink': '  |#red|blue|ops| Intake desk\nstart\nstop',
  }) };
  const model = compileText('!include lanes.ink', options);
  assert.ok(model.ok);
  const expansionTrace = [{ line: 1, column: 1, file: 'review.ink' }];
  assert.deepEqual(model.sourceMap['nodes.0.style.background'], { line: 1, column: 4, file: 'lanes.ink', expansionTrace });
  assert.deepEqual(model.sourceMap['layoutOptions.swimlaneFrames'], { line: 1, column: 3, file: 'lanes.ink', expansionTrace });
  for (const [source, code, column] of [['  |#red-unknown|ops|\nstart', 'text-unsupported', 9],
    ['  |#|ops|\nstart', 'text-syntax', 4], ['  ||\nstart', 'text-syntax', 3], ['start\n|ops|', 'text-syntax', 1]]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.deepEqual([result.diagnostics[0].code, result.diagnostics[0].location.column], [code, column]);
  }
});
