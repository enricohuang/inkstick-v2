import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, validateModel } from '@inkstick/core';

const rule = { selector: { target: 'page' }, style: { background: '#213a44' } };
const diagram = { type: 'class', nodes: [{ id: 'Desk', kind: 'class' }], edges: [] };

test('canonical diagrams accept between one and 4,000 supplied style rules', () => {
  assert.equal(validateModel(diagram).ok, true);
  for (const length of [1, 4000]) assert.equal(validateModel({ ...diagram, styleRules: Array(length).fill(rule) }).ok, true);
  for (const length of [0, 4001]) {
    const result = validateModel({ ...diagram, styleRules: Array(length).fill(rule) });
    assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['schema', 'styleRules']]);
  }
});

test('captured arrow-head schemes share the style-rule budget and locate an overflow', () => {
  const prefix = ['<style>', 'arrow { HeadColor #315875 }', '@media (prefers-color-scheme:dark) {',
    '  arrow { HeadColor #bb486e }', '}', '</style>', 'class Desk', 'class Permit'];
  const input = (count, rows = prefix) => [...rows, ...Array(count).fill('Desk --> Permit')].join('\n');

  const exact = compileText(input(2000));
  assert.ok(exact.ok);
  assert.equal(exact.input.styleRules.length, 4000);
  assert.equal(exact.input.styleRules.at(-1).selector.id, '_head_2000');

  const overflow = compileText(input(2001));
  assert.equal(overflow.ok, false);
  assert.deepEqual(overflow.diagnostics.map(({ code, path, location }) => [code, path, location]),
    [['text-unsupported', 'styleRules', { line: 4, column: 10 }]]);
  assert.match(overflow.diagnostics[0].hint, /split the source into independent diagrams/);

  const withSheetPaint = [prefix[0], 'document { BackgroundColor #e8eee7 }', ...prefix.slice(1)];
  assert.equal(compileText(input(1999, withSheetPaint)).input.styleRules.length, 3999);
  assert.equal(compileText(input(2000, withSheetPaint)).ok, false);
});
