import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-swimlane-width.ink', import.meta.url), 'utf8');
const body = '|receiving| Receiving\nstart\n:Inspect the signed receipt;\n|dispatch| Dispatch\n:File receipt;\nstop';

test('compact global and nested lane widths affect the measured frame geometry', async () => {
  assert.equal(parseText(example).layoutOptions.swimlaneWidth, 'same');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const equal = await render(example, { renderer });
    const columns = equal.layout.nodes.filter(node => node.lane);
    assert.equal(columns[0].width, columns[1].width);
    const minimum = await render('left to right direction\nskinparam swimlaneWidth 530\n' + body, { renderer });
    assert.ok(minimum.layout.nodes.filter(node => node.lane).every(node => node.height >= 530));
  }
});

test('the final global value wins and neutral values restore automatic layout', () => {
  const source = 'skinparam swimlaneWidth 999999999999\n' + body + '\nskinparam swimlaneWidth same';
  const future = compileText(source);
  assert.ok(future.ok);
  assert.equal(future.input.layoutOptions.swimlaneWidth, 'same');
  assert.equal(future.diagnostics.length, 0);
  const reset = compileText(source + '\nskinparam swimlaneWidth -1');
  assert.ok(reset.ok);
  assert.equal(reset.input.layoutOptions?.swimlaneWidth, undefined);
  assert.equal(reset.diagnostics[0].code, 'text-style-noop');
});

test('overflow and inactive settings report a physical location', () => {
  const invalid = compileText('!include overrides.ink\n' + body, {
    sourceName: 'main.ink', include: createMemoryIncludeResolver({ 'overrides.ink': '  skinparam swimlaneWidth 2147483648' }),
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(invalid.diagnostics[0].location, {
    line: 1, column: 27, file: 'overrides.ink', expansionTrace: [{ line: 1, column: 1, file: 'main.ink' }],
  });
  for (const source of ['skinparam swimlaneWidth 200\n:Inspect;', 'skinparam swimlaneWidth 200\nclass Receipt']) {
    const result = compileText(source);
    assert.ok(result.ok);
    assert.equal(result.input.layoutOptions?.swimlaneWidth, undefined);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
  }
});
