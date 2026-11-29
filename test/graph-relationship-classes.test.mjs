import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-relationship-classes.ink', import.meta.url), 'utf8');
const classes = [['priority', 'retention'], ['retention', 'priority'], ['retention'], ['retention']];
const colors = ['#7652a1', '#378668', '#378668', '#a45832'];

test('relationship classes preserve authored order and source-time head paint in drawing XMI', () => {
  const compiled = compileText(example, { sourceName: 'records.ink' });
  assert.equal(compiled.ok, true);
  const model = exportXmi(example).model;
  assert.deepEqual(model.edges.map(edge => edge.styleClasses), classes);
  assert.deepEqual(model.edges.map(edge => edge.style.headColor), colors);
  assert.equal(model.edges[2].link.href, 'https://example.org/records');
  const source = example.split('\n');
  for (let edge = 0; edge < classes.length; edge++) {
    for (const [index, name] of classes[edge].entries()) {
      const origin = compiled.sourceMap[`edges.${edge}.styleClasses.${index}`];
      assert.equal(origin.file, 'records.ink');
      assert.equal(source[origin.line - 1].slice(origin.column - 1, origin.column - 1 + name.length), name);
    }
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} applies the first matching relationship class to each graph head`, async () => {
    const result = await render(example, { renderer, metadata: false });
    assert.deepEqual(result.layout.edges.map(({ edge }) => edge.style.headColor), colors);
    for (const color of new Set(colors)) assert.match(result.svg, new RegExp(`stroke="${color}"`));
  });
}

test('class groups coexist with UML end adornments and display groups in captions', () => {
  const result = validate('class Desk\nclass Records\nDesk "1" --> "*" Records <<file>>: Store <<approved>>\n');
  assert.equal(result.ok, true);
  const [edge] = result.diagram.edges;
  assert.deepEqual([edge.sourceMultiplicity, edge.targetMultiplicity, edge.styleClasses, edge.label],
    ['1', '*', ['file'], 'Store «approved»']);
});

test('group errors point to the option or unclosed opening and keep empty groups in lists', () => {
  const prefix = 'class Desk\nclass Records\nDesk --> Records ';
  const offset = (prefix + '<<file>> ').split('\n').at(-1).length + 1;
  const malformed = validate(prefix + '<<file>> [[https://example.org]]');
  const unclosed = validate(prefix + '<<file');
  assert.equal(malformed.ok, false);
  assert.equal(unclosed.ok, false);
  assert.match(malformed.diagnostics[0].message, /Unexpected option after relationship style groups/);
  assert.equal(malformed.diagnostics[0].location.column, offset);
  assert.match(unclosed.diagnostics[0].message, /Unclosed relationship stereotype group/);
  const multiple = validate(prefix + '<<>><<file>>');
  assert.deepEqual(multiple.diagram.edges[0].styleClasses, ['', 'file']);
});
