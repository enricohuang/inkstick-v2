import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

test('compact link notes keep the written relation and a stable generated edge ID', async () => {
  const source = await readFile(new URL('../examples/source-relationship-notes.ink', import.meta.url), 'utf8');
  const { nodes, edges } = parseText(source);
  assert.deepEqual(edges.map(({ id, from, to }) => [id, from, to]), [
    ['_text_edge_3', 'Dispatch', 'Receipt'], ['_text_edge_4', 'Receipt', 'Dispatch'],
  ]);
  assert.deepEqual(nodes.filter(node => node.kind === 'note').map(node => node.attachment.edge),
    ['_text_edge_3', '_text_edge_4']);
  const { layout } = await render(source);
  assert.deepEqual(layout.noteLinks.map(({ edgeIndex }) => layout.edges[edgeIndex].edge.id), ['_text_edge_3', '_text_edge_4']);
  const shared = parseText('class A\nclass B\nA --> B\nclass C\n' +
    'note on link: First\nnote left on link: Second');
  assert.deepEqual(shared.nodes.filter(node => node.kind === 'note').map(node => node.attachment.edge),
    ['_text_edge_3', '_text_edge_3']);
});

test('note on link validates the earlier relationship and retains located include spans', async () => {
  const missing = compileText('class A\n  note on link: Inspect receipt');
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].location.column, 3);
  assert.match(missing.diagnostics[0].message, /earlier relationship/);
  const annotation = compileText('class A\nnote "Annotation" as N\nN .. A\nnote on link: Review');
  assert.equal(annotation.ok, false);
  assert.match(annotation.diagnostics[0].message, /requires a relationship/);
  const include = createMemoryIncludeResolver({ 'review.iuml': ' note top on link\n  Review context\nend note' });
  const opened = await compileTextAsync('class A\nclass B\nA --> B\n!include review.iuml', { include });
  assert.equal(opened.ok, true, JSON.stringify(opened.diagnostics));
  assert.deepEqual(opened.input.nodes[2].attachment, { edge: '_text_edge_2', position: 'top', floating: false });
  const at = opened.sourceMap['nodes.2.attachment.edge'];
  assert.deepEqual([at.file, at.line, at.column], ['review.iuml', 1, 2]);
});
