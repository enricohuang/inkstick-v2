import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render, renderText, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-while-exit-caption.ink', import.meta.url), 'utf8');
const body = 'start\nwhile (Inspect more?)\n:Read the manifest;\n  endwhile (All checked)';

test('an explicit loop exit at document end stays visible and introduces no additional workflow edge', async () => {
  const result = compileText(source);
  assert.ok(result.ok);
  const decision = result.input.nodes.find(node => node.kind === 'decision');
  assert.equal(decision.outgoingLabel, 'All manifests checked');
  assert.deepEqual(result.sourceMap['nodes.1.outgoingLabel'], { line: 6, column: 11 });
  assert.equal(result.input.edges.length, 3);
  const model = parseText(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const output = await render(source, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(output.svg).model, model);
    assert.equal(output.layout.annotations.length, 1);
    assert.match(output.svg, /All manifests checked/);
    assert.match(output.svg, /data-annotation-role="outgoing-label"/);
  }
  assert.match((await renderText(source)).text, /All manifests checked/);
});

test('a real successor or an empty jump takes ownership of the exit caption', () => {
  const continued = parseText(body + '\n:Release the batch;\nstop');
  const exit = continued.nodes.find(node => node.kind === 'decision');
  assert.equal(exit.outgoingLabel, undefined);
  assert.equal(continued.edges.find(edge => edge.from === exit.id && edge.guard === 'All checked').guardDisplay, 'plain');

  const jumped = parseText(body + '\ngoto done\nlabel done');
  assert.equal(jumped.nodes.find(node => node.kind === 'decision').outgoingLabel, undefined);
  assert.equal(jumped.flowJumps[0].guard, 'All checked');
  assert.equal(jumped.flowJumps[0].edge, undefined);

  const annotated = compileText(body + '\n-> No successor;');
  assert.ok(annotated.ok);
  assert.equal(annotated.input.nodes.find(node => node.kind === 'decision').outgoingLabel, 'All checked');
  assert.ok(annotated.diagnostics.some(row => row.code === 'text-arrow-noop'));
});

test('an included exit label decodes escape rows and retains the physical caption location', () => {
  const included = 'while (More?)\n:Read;\n  endwhile (All\\nchecked)';
  const result = compileText('start\n!include loop.ink', {
    sourceName: 'delivery.ink', include: createMemoryIncludeResolver({ 'loop.ink': included }),
  });
  assert.ok(result.ok);
  assert.equal(result.input.nodes[1].outgoingLabel, 'All\nchecked');
  const location = result.sourceMap['nodes.1.outgoingLabel'];
  assert.equal(location.line, 3);
  assert.equal(location.column, 13);
  assert.equal(location.file, 'loop.ink');
});
