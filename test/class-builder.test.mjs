import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, DiagramError, parseDiagram } from '@inkstick/core';

test('the Class builder produces the same canonical model as JSON', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/class.json', import.meta.url), 'utf8'));
  const builder = diagram('class').class('Article').class('Entry')
    .inherit('Article', 'Entry', { layout: { direction: 'down', priority: 'normal' } });
  assert.deepEqual(builder.build(), parseDiagram(input));
  assert.deepEqual(JSON.parse(JSON.stringify(builder)), parseDiagram(input));
});

test('the builder uses the shared default relation and rejects unresolved ends', () => {
  const builder = diagram('class').class('Article').connect('Article', 'Entry');
  assert.throws(() => builder.build(), error => error instanceof DiagramError
    && error.diagnostics[0].code === 'unknown-endpoint');
  builder.class('Entry');
  assert.deepEqual(builder.build().edges, [{ from: 'Article', to: 'Entry', kind: 'association' }]);
});
