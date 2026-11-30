import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-while-review.ink', import.meta.url), 'utf8');

test('while body, early exit and false guard preserve their real directed flow', async () => {
  const model = parseText(sample);
  const loop = model.nodes.find(node => node.label === 'More packages in the batch?');
  const label = text => model.nodes.find(node => node.label === text).id;
  const exit = model.edges.find(edge => edge.from === loop.id && edge.guard === 'batch complete').to;
  assert.equal(model.nodes.find(node => node.id === exit).kind, 'merge');
  assert.ok(model.edges.some(edge => edge.from === label('Set parcel aside') && edge.to === exit));
  assert.ok(model.edges.some(edge => edge.from === loop.id && edge.to === label('Scan label') && edge.guard === 'keep scanning'));
  assert.ok(model.edges.some(edge => edge.from === exit && edge.to === label('Close the batch')));
  const returned = model.edges.find(edge => edge.to === loop.id && edge.from !== model.nodes[0].id);
  assert.equal(model.nodes.find(node => node.id === returned.from).kind, 'merge');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    assert.ok(layout.edges.every(edge => edge.points.length >= 2 && edge.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))));
    assert.match(svg, /batch complete/);
    assert.match(svg, /keep scanning/);
  }
});

test('nested loops bind breaks to the nearest loop and preserve a separate return anchor', () => {
  const source = [
    'diagram flowchart', 'start', 'WHILE (More jobs?)', 'while (Ready(queue)?) is (yes)', ':Check job;',
    'break', 'end while (no);', ':Finish job;', 'label return_here', 'endwhile', ':Handle report;', 'goto return_here',
  ].join('\n');
  const result = compileText(source);
  assert.ok(result.ok);
  const model = parseText(source);
  const [anchor] = model.flowAnchors;
  assert.equal(model.nodes.find(node => node.id === anchor.before).label, 'More jobs?');
  assert.equal(model.nodes.find(node => node.id === anchor.after[0]).label, 'Finish job');
  const [jump] = model.flowJumps;
  assert.equal(jump.to, anchor.id);
  assert.equal(model.edges.find(edge => edge.id === jump.edge).to, anchor.before);
  const inner = model.nodes.find(node => node.label === 'Ready(queue)?');
  const innerExit = model.edges.find(edge => edge.from === inner.id && edge.guard === 'no').to;
  assert.ok(model.edges.some(edge => edge.from === innerExit && edge.to === anchor.after[0]));
  assert.deepEqual(result.sourceMap['nodes.2.label'], { line: 4, column: 8 });
});

test('while closers and malformed captions keep precise source diagnostics', () => {
  const cases = [
    ['start\nwhile More\nendwhile', 2, 7],
    ['start\nwhile (More\nendwhile', 2, 7],
    ['start\nwhile (More)\nendwhile ()', 3, 10],
    ['start\nwhile (More)\nendwhile (done) ;', 3, 17],
  ];
  for (const [source, line, column] of cases) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line, column });
  }
  const open = compileText('start\nwhile (Another item?)\n:Record item;');
  assert.ok(open.ok);
  assert.ok(open.diagnostics.some(row => row.code === 'text-implicit-close' && row.location.line === 2));
});
