import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/graph-element-source.ink', import.meta.url), 'utf8');

test('native whole-element controls bind forward aliases and retain their locations', () => {
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.viewRules, [
    { action: 'hide', selector: { kind: 'id', value: 'WorkSheet' }, area: 'element' },
    { action: 'remove', selector: { kind: 'id', value: 'Archive' }, area: 'element' },
  ]);
  assert.deepEqual(result.sourceMap['viewRules.0.selector.value'], { line: 4, column: 6 });
  assert.deepEqual(result.sourceMap['viewRules.1.selector.value'], { line: 5, column: 8 });
  assert.ok(parseText(source).nodes.some(node => node.id === 'Archive'));
});

test('qualified scope, whole-element recovery and Sequence dispatch keep native meaning', () => {
  const scoped = compileText('package Dispatch {\nclass Review\nclass Receipt\nhide *\n}\nclass External');
  assert.equal(scoped.ok, true);
  assert.deepEqual(scoped.input.viewRules.map(rule => rule.selector.value), ['Review', 'Receipt']);
  const singleton = compileText('class Review\nhide Review');
  assert.equal(singleton.ok, true);
  assert.deepEqual(singleton.input.viewRules.map(rule => rule.action), ['hide', 'show']);
  assert.equal(singleton.diagnostics[0].code, 'text-notation-noop');
  assert.deepEqual(singleton.diagnostics[0].location, { line: 2, column: 1 });
  const sequence = compileText('actor Ada\nAda -> Ben\nhide members');
  assert.equal(sequence.ok, true);
  assert.equal(sequence.input.type, 'sequence');
  assert.equal(sequence.diagnostics[0].code, 'sequence-member-visibility');
  const useCase = compileText('actor Ada\nhide Ada');
  assert.equal(useCase.ok, true);
  assert.equal(useCase.input.type, 'use-case');
});

for (const renderer of rendererNames) {
  test(`${renderer} honours the compact controls with canonical view drawing`, async () => {
    const { svg, layout } = await render(source, { renderer, metadata: false });
    assert.equal(svg, (await render(parseText(source), { renderer, metadata: false })).svg);
    assert.equal(layout.nodes.some(node => node.node.id === 'WorkSheet'), true);
    assert.equal(layout.nodes.some(node => node.node.id === 'Archive'), false);
    assert.doesNotMatch(svg, /Review worksheet|Archive|prepares draft|consults archive/);
    assert.match(svg, /Receipt/);
  });
}
