import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render,
} from '@inkstick/core';

test('standalone notes share graph identities and keep literal note body commands', async () => {
  const source = await readFile(new URL('../examples/standalone-graph-notes.ink', import.meta.url), 'utf8');
  const parsed = parseText(source);
  assert.deepEqual(parsed.nodes.map(node => [node.id, node.kind]), [
    ['Request', 'class'], ['Audit', 'note'], ['Window', 'note'],
  ]);
  assert.match(parsed.nodes[2].label, /morning\.\nRecord/);
  assert.match((await render(source)).svg, /printed/);
  const literal = compileText('note as Steps\n  participant Still prose\n  newpage\n  clock Example\nend note');
  assert.equal(literal.ok, true, JSON.stringify(literal.diagnostics));
  assert.equal(literal.input.type, 'class');
  assert.equal(literal.input.nodes[0].label, 'participant Still prose\nnewpage\nclock Example');
});

test('graph note diagnostics and decoded display rows retain physical source', async () => {
  const include = createMemoryIncludeResolver({ 'notes.iuml': '  note "One\\nTwo" as Review [[https://example.org/review]]' });
  const parsed = await compileTextAsync('class Request\n!include notes.iuml', { include });
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  assert.equal(parsed.input.nodes[1].link.href, 'https://example.org/review');
  const row = parsed.sourceMap['nodes.1.label.$display.1'];
  assert.equal(row.file, 'notes.iuml');
  assert.equal(row.line, 1);
  assert.ok(row.displayColumns.length === 3);
  const invalid = compileText('class Request\n  note as Review\n  missing end');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].location.line, 2);
  assert.equal(invalid.diagnostics[0].location.column, 3);
  assert.match(invalid.diagnostics[0].hint, /end note/);
  const sequence = compileText('participant Request\nnote "Prose" as Review');
  assert.equal(sequence.diagnostics[0].code, 'text-syntax');
});
