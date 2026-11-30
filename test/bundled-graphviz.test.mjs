import assert from 'node:assert/strict';
import test from 'node:test';
import { checkBundledGraphviz } from '@inkstick/core';

test('the pinned bundled Graphviz checks its active JSON layout plugin', async () => {
  const expected = { kind: 'wasm', version: '16.1.0', jsonLayout: true };
  assert.deepEqual(await checkBundledGraphviz(), expected);
  const concurrent = await Promise.all(Array.from({ length: 6 }, () => checkBundledGraphviz()));
  assert.deepEqual(concurrent, Array(6).fill(expected));
});
