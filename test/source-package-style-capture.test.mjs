import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-package-style-capture.ink', import.meta.url), 'utf8');
const views = input => input.nodes.filter(node => node.kind === 'package').map(node => [node.id, node.style?.packageStyle]);

test('the first multiline Package captures the visible source stencil for later Packages', async () => {
  const result = compileText(example);
  assert.ok(result.ok);
  assert.deepEqual(views(result.input), [['Desk', 'folder'], ['Inventory', 'folder']]);
  assert.deepEqual(result.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-style-noop', 8, 24]]);
  assert.equal(result.sourceMap['nodes.0.style.packageStyle'].line, 3);
  for (const renderer of rendererNames) {
    const { svg } = await render(parseText(example), { renderer });
    assert.equal((svg.match(/data-description-shape="folder"/g) ?? []).length, 2);
  }
});

test('an inferred namespace and an inline-empty Package use the last setting', () => {
  assert.deepEqual(views(parseText('class Desk.Loan\nskinparam packageStyle card')), [['Desk', 'card']]);
  const inline = 'package Desk {}\nclass Loan\nskinparam packageStyle database';
  assert.deepEqual(views(parseText(inline)), [['Desk', 'database']]);
});

test('an ineffective qualified or unused setting remains a located warning', () => {
  const qualified = compileText('skinparam packageStyle<<staff>> frame\npackage Desk {}');
  assert.ok(qualified.ok);
  assert.deepEqual(views(qualified.input), [['Desk', undefined]]);
  assert.equal(qualified.diagnostics[0].location.column, 33);
  const unused = compileText('skinparam packageStyle cloud\nDesk -> Tools: Reconcile');
  assert.equal(unused.ok, true);
  assert.deepEqual(unused.diagnostics.map(d => [d.code, d.location.column]), [['text-style-noop', 24]]);
});
