import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { nodeStereotypes, nodeStereotypeLabels } from '@inkstick/core';

const example = fileURLToPath(new URL('../examples/stereotype-lookups.mjs', import.meta.url));

test('the stereotype example keeps selector names and printable captions independent', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [example]);
  assert.deepEqual(JSON.parse(stdout), {
    selectors: ['inspection', 'priority'],
    captions: ['Inspection required', '<<priority>>'],
  });
});

test('the ordered form takes precedence and explicit delimiters override the diagram format', () => {
  const node = { stereotype: 'old', stereotypes: [
    { name: 'first', label: 'First review', delimiters: 'guillemet' },
    { name: 'next', label: '', delimiters: 'none' },
    'last',
  ] };
  assert.deepEqual(nodeStereotypes(node), ['first', 'next', 'last']);
  assert.deepEqual(nodeStereotypeLabels(node, 'angle'), ['«First review»', '', '<<last>>']);
  assert.deepEqual(nodeStereotypeLabels({ stereotype: 'single' }), ['«single»']);
  assert.deepEqual(nodeStereotypes({ stereotype: 'old', stereotypes: [] }), []);
  assert.deepEqual(nodeStereotypeLabels({ stereotype: '' }), []);
});
