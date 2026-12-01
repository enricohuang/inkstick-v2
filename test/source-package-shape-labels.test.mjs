import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-package-shape-labels.ink', import.meta.url), 'utf8');
const model = () => parseText(source);

test('a single Package shape label chooses a stencil and omits just its own caption', async () => {
  const drawing = model();
  const lending = drawing.nodes.find(node => node.id === 'Lending');
  assert.equal(lending.style.packageStyle, 'folder');
  assert.equal(lending.stereotype, 'Folder');
  assert.deepEqual(drawing.viewRules.map(rule => [rule.area, rule.selector.value]), [['stereotype', 'Lending']]);
  for (const renderer of rendererNames) {
    const { layout } = await render(drawing, { renderer });
    const placed = layout.nodes.find(({ node }) => node.id === 'Lending');
    assert.equal(placed.node.descriptionShape, 'folder');
    assert.deepEqual(placed.header.map(row => row.text), ['Lending catalog']);
  }
});

test('an ordered label list remains visible and a reopened Package preserves an earlier caption', async () => {
  const drawing = model();
  const inventory = drawing.nodes.find(node => node.id === 'Inventory');
  const register = drawing.nodes.find(node => node.id === 'Register');
  assert.deepEqual(inventory.stereotypes, ['Cloud', 'Verified']);
  assert.equal(inventory.style.packageStyle, 'rectangle');
  assert.equal(register.stereotype, 'Documented');
  assert.equal(register.style.packageStyle, 'card');
  const { layout } = await render(drawing);
  assert.match(layout.nodes.find(({ node }) => node.id === 'Register').header.map(row => row.text).join(' '), /Documented/);
});

test('a nested Package shape choice locates the content and keeps its namespace', () => {
  const source = 'namespace Tools {\n  package Loans <<Folder>> {\n    class Member\n  }\n}';
  const compiled = compileText(source);
  assert.ok(compiled.ok);
  const index = compiled.input.nodes.findIndex(node => node.id === 'Loans');
  assert.equal(compiled.input.nodes[index].parent, 'Tools');
  const at = compiled.sourceMap[`nodes.${index}.style.packageStyle`];
  assert.deepEqual([at.line, at.column], [2, 19]);
});
