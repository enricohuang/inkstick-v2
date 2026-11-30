import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

test('positioned graph notes lower to measured attachments and preserve the previous written endpoint', async () => {
  const source = await readFile(new URL('../examples/source-positioned-graph-notes.ink', import.meta.url), 'utf8');
  const { nodes, edges } = parseText(source);
  assert.deepEqual(nodes.filter(node => node.kind === 'note').map(({ id, attachment }) => [id, attachment]), [
    ['_text_note_1', { of: 'Request', position: 'left', floating: false }],
    ['_text_note_2', { of: 'Dispatch', position: 'bottom', floating: false }],
  ]);
  assert.equal(edges.length, 1);
  const { layout } = await render(source);
  const [owner, note] = ['Request', '_text_note_1'].map(id => layout.nodes.find(node => node.node.id === id));
  assert.ok(note.x + note.width <= owner.x);
  const chained = parseText('class A\nclass B\nB --> A\nnote left: First\nnote right: Second');
  assert.deepEqual(chained.nodes.filter(node => node.kind === 'note').map(node => node.attachment.of), ['A', '_text_note_1']);
});

test('included note bodies retain positions and invalid references point to their written target', async () => {
  const include = createMemoryIncludeResolver({ 'notes.iuml': 'note top of Receipt\n  First step\n  newpage\nend note' });
  const good = await compileTextAsync('class Receipt\n!include notes.iuml', { include });
  assert.equal(good.ok, true, JSON.stringify(good.diagnostics));
  assert.equal(good.input.nodes[1].label, 'First step\nnewpage');
  const target = good.sourceMap['nodes.1.attachment.of'];
  assert.deepEqual([target.file, target.line, target.column], ['notes.iuml', 1, 13]);
  const invalid = compileText('class Receipt\n  note right of Missing: Review');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].location.line, 2);
  assert.equal(invalid.diagnostics[0].location.column, 17);
  assert.match(invalid.diagnostics[0].message, /Unknown note target.*Missing/);
});
