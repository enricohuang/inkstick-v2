import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

test('compact ratios lower the final height-to-width preference and preserve graph semantics', async () => {
  const source = await readFile(new URL('../examples/source-graph-aspect.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.input.layoutOptions.aspectRatio, 2);
  assert.deepEqual(result.sourceMap['layoutOptions.aspectRatio'], { line: 2, column: 1 });
  const wide = parseText(source);
  const tall = parseText(source.replace('ratio 0.5', 'ratio 0.5\n!pragma ratio 2'));
  assert.equal(tall.layoutOptions.aspectRatio, .5);
  assert.deepEqual(tall.nodes, wide.nodes);
  assert.deepEqual(tall.edges, wide.edges);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const w = await render(wide, { renderer }), t = await render(tall, { renderer });
    assert.ok(w.width > w.height && t.height > t.width);
  }
});

test('ratio fallbacks, syntax, and physical include origins are distinct', async () => {
  const body = '\nclass Intake\nclass Release\nIntake --> Release';
  const quoted = compileText('!pragma ratio "1e2"' + body);
  assert.equal(quoted.input.layoutOptions.aspectRatio, .01);
  const prefix = compileText('!pragma ratio 1e2' + body);
  assert.equal(prefix.input.layoutOptions.aspectRatio, 1);
  assert.equal(prefix.diagnostics[0].code, 'text-pragma-fallback');
  const include = createMemoryIncludeResolver({ 'view.iuml': '\n  !pragma aspect 3\n  !pragma ratio 2' });
  const included = await compileTextAsync('!include view.iuml' + body, { include });
  const at = included.sourceMap['layoutOptions.aspectRatio'];
  assert.deepEqual([at.file, at.line, at.column], ['view.iuml', 3, 3]);
  assert.equal(included.diagnostics[0].location.file, 'view.iuml');
  const invalid = compileText('  !pragma ratio 1,2' + body);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 3 });
  const inactive = compileText('!pragma ratio 2\n!pragma layout elk' + body);
  assert.equal(inactive.input.layoutOptions.aspectRatio, undefined);
  assert.ok(inactive.diagnostics.some(diagnostic => diagnostic.code === 'text-pragma-noop'));
  const workflow = compileText('!pragma ratio 2\nstart\n:Inspect;\nstop');
  assert.equal(workflow.input.type, 'activity');
  assert.equal(workflow.input.layoutOptions?.aspectRatio, undefined);
  assert.equal(workflow.diagnostics[0].code, 'text-pragma-noop');
  const literal = parseText('class Intake\nnote right of Intake\n!pragma ratio 1,2\nend note');
  assert.equal(literal.nodes[1].label, '!pragma ratio 1,2');
  assert.equal(literal.layoutOptions?.aspectRatio, undefined);
});
