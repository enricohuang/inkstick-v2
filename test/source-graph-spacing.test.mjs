import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, renderSvg } from '@inkstick/core';

const classes = 'class Dispatch\nclass Pallet\nclass Crate\nDispatch -- Pallet\nDispatch -- Crate';

test('global gap syntax selects canonical axes and physical source tokens', async () => {
  const source = 'skinparam nodesep 40\nskinparam ranksep 110\n' + classes;
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.layoutOptions, { nodeSpacing: 40, rankSpacing: 110 });
  assert.equal(result.sourceMap['layoutOptions.rankSpacing'].line, 2);
  assert.equal(result.sourceMap['layoutOptions.rankSpacing'].column, 19);
  assert.equal(await renderSvg(source), await renderSvg(result.input));
});

test('a later reset and an overwritten overflow preserve source defaults', () => {
  const source = 'skinparam nodesep 2147483648\nskinparam nodesep 40\nskinparam ranksep 12\nskinparam ranksep 0\n' + classes;
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.layoutOptions, { nodeSpacing: 40 });
  assert.match(result.diagnostics[0].message, /native default fallback/);
  const overflow = compileText('skinparam nodesep 2147483648\n' + classes);
  assert.equal(overflow.diagnostics.at(-1).code, 'text-unsupported');
});

test('layout options resolve through includes and ignore unsupported families', async () => {
  const source = '!include gaps.iuml\n' + classes;
  const include = createMemoryIncludeResolver({ 'gaps.iuml': 'skinparam {\n  nodesep 52\n}\n' });
  const result = await compileTextAsync(source, { include });
  assert.ok(result.ok);
  assert.equal(result.input.layoutOptions.nodeSpacing, 52);
  assert.equal(result.sourceMap['layoutOptions.nodeSpacing'].file, 'gaps.iuml');
  const sequence = compileText('skinparam ranksep 50\nDispatch -> Pallet: Ready');
  assert.ok(sequence.ok);
  assert.equal(sequence.input.layoutOptions, undefined);
  assert.equal(sequence.diagnostics[0].code, 'text-style-noop');
});
