import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, compileTextAsync, parseText } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-named-tests.ink', import.meta.url), 'utf8');

test('a named classic sender opens a decision with the same flow as an explicit arrow', async () => {
  const result = compileText(sample);
  assert.equal(result.ok, true);
  assert.equal(result.sourceActivityDialect, 'legacy');
  assert.deepEqual(result.diagnostics.map(x => [x.code, x.location.line, x.location.column]),
    [['legacy-source-if', 3, 1]]);
  assert.deepEqual(parseText(sample), parseText(sample.replace('audit if', 'audit --> if')));
  assert.equal((await compileTextAsync(sample)).sourceActivityDialect, 'legacy');
  assert.equal(compileText('diagram flowchart\nstart\n:Audit;\nstop').sourceActivityDialect, 'modern');
  assert.equal(compileText('Alice -> Bob: a report').sourceActivityDialect, undefined);
});

test('native same-line else if starts a separate action and retains the outer scope warning', () => {
  const source = '(*) --> if ready then\n--> Commit\nelse if retry then\n--> Review\nendif';
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(x => x.code), ['legacy-else-if', 'legacy-open-branch']);
  const model = parseText(source);
  const detached = model.nodes.find(node => node.label === 'else');
  const retry = model.nodes.find(node => node.label === 'retry');
  assert.ok(!model.edges.some(edge => edge.to === detached.id));
  assert.ok(model.edges.some(edge => edge.from === detached.id && edge.to === retry.id));
  const connected = parseText(source.replace('else if', 'else\nif'));
  assert.ok(connected.edges.some(edge =>
    edge.from === connected.nodes.find(node => node.label === 'ready').id &&
    edge.to === connected.nodes.find(node => node.label === 'retry').id));
});

test('named test spacing and missing captions identify the authored location', () => {
  const spaced = compileText('(*) --> A\n  audit\tif ready then\n--> B\nendif');
  assert.equal(spaced.ok, false);
  assert.deepEqual([spaced.diagnostics[0].location.line, spaced.diagnostics[0].location.column], [2, 9]);
  const missing = compileText('(*) --> A\naudit if\n--> (*)');
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].location.column, 9);
  const extended = compileText('(*) --> if ready\n--> A\nelse\tif retry then\n--> B\nendif');
  assert.equal(extended.ok, true);
  assert.deepEqual(extended.diagnostics.map(x => x.code),
    ['legacy-else-if', 'legacy-if-spacing-extension', 'legacy-open-branch']);
});
