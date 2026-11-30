import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-workflow-jumps.ink', import.meta.url), 'utf8');

test('backward and forward jumps keep guarded flows, captions and authored destinations', async () => {
  const compiled = compileText(sample);
  assert.ok(compiled.ok);
  const model = parseText(sample);
  const names = new Map(model.nodes.map(node => [node.id, node.label]));
  const anchors = new Map(model.flowAnchors.map(anchor => [anchor.id, anchor]));
  const targets = model.flowJumps.map(jump => names.get(anchors.get(jump.to).before));
  assert.deepEqual(targets, ['Inspect package', 'Mark shipment ready']);
  assert.deepEqual(model.flowJumps[0].label, 'request a second inspection');
  assert.deepEqual(model.flowJumps[0].guard, 'yes');
  for (const jump of model.flowJumps) assert.ok(model.edges.some(edge => edge.id === jump.edge));
  assert.deepEqual(compiled.sourceMap['flowJumps.0'], { line: 8, column: 3 });
  assert.deepEqual(compiled.sourceMap['flowJumps.0.label'], { line: 7, column: 3 });
  assert.deepEqual(compiled.sourceMap['flowAnchors.0'], { line: 4, column: 1 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.equal(layout.edges.filter(edge => edge.derived === 'flow-jump').length, 2);
    assert.equal(layout.nodes.length, model.nodes.length);
    assert.match(svg, /request a second inspection/);
  }
});

test('an empty conditional arm keeps its continuation at the merge and later anchors keep distinct identities', () => {
  const source = [
    'start', 'if (Ready?) then (yes)', '  label target', 'else (no)', '  :Delay;', '  goto target',
    'endif', 'label target', ':Continue;', 'goto target', ':Open manual work;', 'goto missing',
    ':Open alternate work;', 'goto missing', 'label idle',
  ].join('\n');
  const result = compileText(source);
  assert.ok(result.ok);
  const model = parseText(source);
  const [first, second, ...unresolved] = model.flowJumps;
  const destinations = new Map(model.flowAnchors.map(anchor => [anchor.id, model.nodes.find(node => node.id === anchor.before)]));
  assert.equal(destinations.get(first.to).kind, 'merge');
  assert.equal(destinations.get(second.to).label, 'Continue');
  assert.notEqual(first.to, second.to);
  assert.equal(new Set(unresolved.map(jump => jump.to)).size, 2);
  assert.ok(unresolved.every(jump => !jump.edge && destinations.get(jump.to) === undefined));
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line]), [
    ['text-label-redefined', 8], ['text-goto-unresolved', 12], ['text-goto-unresolved', 14], ['text-label-noop', 15],
  ]);
});

test('Unicode and numeric names bind, malformed names keep physical include origins', () => {
  for (const name of ['7', '查核', 'retry.manual-queue']) {
    const input = 'diagram flowchart\nstart\ngoto ' + name + '\nlabel ' + name + '\n:Check record;';
    assert.equal(parseText(input).flowJumps.length, 1);
  }
  const included = compileText('start\n!include steps.ink', {
    sourceName: 'dispatch.ink',
    include: createMemoryIncludeResolver({ 'steps.ink': ':Inspect;\n  goto "bad"' }),
  });
  assert.equal(included.ok, false);
  assert.equal(included.diagnostics[0].code, 'text-syntax');
  assert.equal(included.diagnostics[0].location.line, 2);
  assert.equal(included.diagnostics[0].location.column, 7);
  assert.equal(included.diagnostics[0].location.file, 'steps.ink');
});

test('leading workflow labels defer family choice until a real Activity statement', () => {
  const model = parseText('label landing\n:Inspect the seal;\nstop');
  assert.equal(model.type, 'activity');
  assert.equal(model.nodes[0].label, 'Inspect the seal');

  const description = parseText('label Seal\nagent Clerk\nSeal <|.. Clerk');
  assert.equal(description.type, 'deployment');
  assert.equal(description.nodes[0].descriptionShape, 'label');
});
