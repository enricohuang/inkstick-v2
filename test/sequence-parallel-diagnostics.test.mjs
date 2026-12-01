import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createMemoryIncludeResolver, parseTextAsync, render, renderText, renderDocuments } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-parallel-diagnostics.ink', import.meta.url), 'utf8');

function warning(diagnostics) {
  const results = diagnostics.filter(row => row.code === 'sequence-parallel-shaft-overlap');
  assert.equal(results.length, 1);
  return results[0];
}
const location = ({line,column}) => ({line,column});

test('render and terminal export locate the physical ampersand once', async () => {
  for (const output of [await render(example), await renderText(example)]) {
    const row = warning(output.diagnostics);
    assert.equal(row.path, 'events.1.parallel');
    assert.deepEqual(location(row.location), { line: 6, column: 3 });
    assert.match(row.sourceLine, /\s+& Dock/);
  }
});

test('document exports retain locations in the selected source envelope', async () => {
  const packet = '@startuml loading\nclass Receipt\n@enduml\n' + example.replace('@startuml', '@startuml(id=PICKUP) pickup');
  const [artifact] = await renderDocuments(packet, { document: 'PICKUP' });
  const row = warning(artifact.diagnostics);
  assert.deepEqual(location(row.location), { line: 9, column: 3 });
});

test('asynchronous source modules retain the original file and include trace', async () => {
  const resolve = createMemoryIncludeResolver({ 'dispatch/conflict.ink': '  & Dock --> Desk: Reply' });
  const source = 'sequence\nDesk -> Dock: Reserve\n!include conflict.ink';
  const model = await parseTextAsync(source, {
    sourceName: 'dispatch/root.ink', include: async request => resolve(request),
  });
  const row = warning((await render(model)).diagnostics);
  assert.equal(row.location.file, 'dispatch/conflict.ink');
  assert.deepEqual(location(row.location), { line: 1, column: 3 });
  assert.match(row.sourceLine, /Dock --> Desk/);
  assert.equal(row.expansionTrace[0].file, 'dispatch/root.ink');
});

test('CLI writes compact view warnings alongside complete SVG and terminal data', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  for (const format of ['svg','utxt']) {
    const result = spawnSync(process.execPath, [cli,'render','-','--format',format], {
      input: example, encoding: 'utf8', timeout: 20000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal((result.stderr.match(/Intersecting parallel message shafts/g) ?? []).length, 1);
    assert.match(result.stderr, /6:3/);
    assert.ok(result.stdout.includes(format === 'svg' ? '</svg>' : 'Reserve collection'));
  }
});
