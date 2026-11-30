import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

test('the final unqualified generic display setting applies to earlier classifiers', async () => {
  const source = await readFile(new URL('../examples/source-generic-display.ink', import.meta.url), 'utf8');
  const inline = parseText(source), boxed = parseText(source.replace('genericDisplay old', 'genericDisplay new'));
  assert.equal(inline.templateDisplay, 'inline');
  assert.equal(boxed.templateDisplay, 'box');
  assert.deepEqual(inline.nodes, boxed.nodes);
  assert.deepEqual(inline.edges, boxed.edges);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const inlineView = await render(inline, { renderer });
    const boxedView = await render(boxed, { renderer });
    assert.ok(inlineView.layout.nodes.every(node => node.template === undefined));
    assert.ok(boxedView.layout.nodes.every(node => node.template !== undefined));
    assert.ok(inlineView.svg.includes('Search index&lt;Key, Receipt&gt;'));
    assert.ok(boxedView.svg.includes('data-template-owner="Index"'));
  }
});

test('root blocks apply and scoped settings retain exact warning origins', () => {
  const root = 'class Ledger<Key>\nskinparam {\n  genericDisplay OLD\n}\n';
  const compiled = compileText(root);
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.templateDisplay, 'inline');
  assert.deepEqual(compiled.sourceMap.templateDisplay, { line: 3, column: 18 });
  const qualified = validate(root + 'skinparam genericDisplay<<review>> new');
  assert.equal(qualified.diagram.templateDisplay, 'inline');
  assert.equal(qualified.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(qualified.diagnostics[0].location, { line: 5, column: 36 });
  const fallback = validate(root + 'skinparam genericDisplay "old"');
  assert.equal(fallback.diagram.templateDisplay, 'box');
  assert.match(fallback.diagnostics[0].message, /boxed fallback/);
  const sequence = validate('participant Alice\nparticipant Bob\nskinparam genericDisplay old\nAlice -> Bob: lookup');
  assert.equal(sequence.diagram.type, 'sequence');
  assert.equal(sequence.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(sequence.diagnostics[0].location, { line: 3, column: 26 });
});
