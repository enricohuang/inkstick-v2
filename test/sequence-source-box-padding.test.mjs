import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

const boxSource = 'box "Pickup service"\nparticipant Desk\nparticipant Locker\nend box\nDesk -> Archive: File';

test('the last global BoxPadding setting keeps the physical origin from its include', () => {
  const source = 'skinparam BoxPadding 10\n!include spacing.ink\n' + boxSource;
  const options = {
    sourceName: 'pickup.ink',
    include: createMemoryIncludeResolver({ 'spacing.ink': 'skinparam {\n  BoxPadding 2.5\n}' }),
  };
  const collected = compileText(source, options);
  assert.ok(collected.ok);
  assert.equal(collected.input.boxBoundaryPadding, 2.5);
  assert.deepEqual(collected.sourceMap.boxBoundaryPadding, {
    file: 'spacing.ink', line: 2, column: 14,
    expansionTrace: [{ file: 'pickup.ink', line: 2, column: 1 }],
  });
});

test('source zero fallback, overflow and inactive usage retain separate diagnostics', () => {
  const fallback = compileText('skinparam BoxPadding 8px\n' + boxSource);
  const overflow = compileText('skinparam BoxPadding 2147483648\n' + boxSource);
  const inactive = compileText('skinparam BoxPadding 10\nclass Receipt');
  assert.equal(fallback.input.boxBoundaryPadding, 0);
  assert.equal(overflow.ok, false);
  assert.ok(inactive.ok);
  assert.equal(inactive.input.boxBoundaryPadding, undefined);
  assert.deepEqual([fallback, overflow, inactive].map(result =>
    result.diagnostics.map(issue => [issue.code, issue.location.column])),
  [[['text-style-noop', 22]], [['text-unsupported', 22]], [['text-style-noop', 22]]]);
});

test('compact BoxPadding lowers to the same measured geometry as canonical JSON', async () => {
  const source = await readFile(new URL('../examples/sequence-box-padding-source.ink', import.meta.url), 'utf8');
  const canonical = parseText(source.replace('BoxPadding 18', 'BoxPadding 0'));
  canonical.boxBoundaryPadding = 18;
  const sourceModel = parseText(source);
  assert.deepEqual(sourceModel, canonical);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const written = await render(sourceModel, { renderer });
    const explicit = await render(canonical, { renderer });
    assert.deepEqual(written.layout, explicit.layout);
  }
});
