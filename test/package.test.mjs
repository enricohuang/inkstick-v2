import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultUmlVersion } from '@inkstick/core';

test('the package loads from its built ESM entry point', () => {
  assert.equal(defaultUmlVersion, '2.5.1');
});
