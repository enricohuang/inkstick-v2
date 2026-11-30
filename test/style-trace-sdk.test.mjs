import assert from 'node:assert/strict';
import test from 'node:test';
import { captureStyleTrace, resolveStyle } from '@inkstick/core';

const base = { selector: { target: 'element' }, style: { color: 'navy' } };
const selected = { selector: { target: 'node', id: 'Gate' }, style: { text: { bold: true } } };
const query = { target: 'node', id: 'Gate' };
const graph = { type: 'class', styleRules: [selected, base] };

test('style receipts retain the original order after cascade sorting', async () => {
  const { value, trace } = await captureStyleTrace(() => {
    resolveStyle(graph, query);
    return resolveStyle(graph, query);
  });
  assert.equal(value.color, 'navy');
  assert.equal(trace.contexts.length, 1);
  assert.deepEqual(trace.contexts[0].matches.map(entry => entry.index), [1, 0]);
  assert.deepEqual(trace.contexts[0].subject, query);
  assert.equal(trace.truncated, false);
});

test('concurrent asynchronous and nested calls keep distinct subjects', async () => {
  const work = (id, colorScheme) => captureStyleTrace(async () => {
    await Promise.resolve();
    const nested = await captureStyleTrace(() => resolveStyle(graph, { target: 'node', id: 'Nested' }));
    assert.equal(nested.trace.contexts[0].subject.id, 'Nested');
    return resolveStyle({ ...graph, colorScheme }, { target: 'node', id });
  });
  const [first, second] = await Promise.all([work('A', 'light'), work('B', 'dark')]);
  assert.deepEqual(first.trace.contexts.map(context => [context.subject.id, context.colorScheme]), [['A','light']]);
  assert.deepEqual(second.trace.contexts.map(context => [context.subject.id, context.colorScheme]), [['B','dark']]);
});

test('trace limits preserve earlier contexts and bound repeated rule matches', async () => {
  const diagram = { type: 'class', styleRules: Array.from({ length: 68 }, () => base) };
  const { trace } = await captureStyleTrace(() => {
    for (let index = 0; index < 258; index++) resolveStyle(diagram, { target: 'node', id: 'Gate' + index });
  });
  assert.equal(trace.contexts.length, 256);
  assert.equal(trace.truncated, true);
  assert.equal(trace.contexts[0].matches.length, 64);
  assert.equal(trace.contexts[0].matchesTruncated, true);
  assert.equal(trace.contexts[0].matches.at(-1).index, 63);
});
