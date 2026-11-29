import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-qualified-shafts.ink', import.meta.url), 'utf8');
const ids = ['_link_style_1', '_link_style_2', '_link_style_3'];
const gradient = { kind: 'linear-gradient', from: '#437dad', to: '#9b6d25', direction: 'horizontal' };
const expected = [
  undefined, { color: '#358367', width: 3, dash: [6, 3], strokeGradient: null },
  { color: '#437dad', width: 3, dash: [6, 3], strokeGradient: gradient }, undefined,
];

test('qualified shaft rules capture preceding declarations and retain canonical IDs and origins', () => {
  const compiled = compileText(example);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.edges.map(edge => edge.id), [...ids, undefined]);
  const rules = compiled.input.styleRules;
  const edgeRules = rules.filter(rule => rule.selector.target === 'edge');
  assert.deepEqual(edgeRules.filter(rule => rule.selector.stereotype).map(rule => rule.selector.excludeIds),
    [ids, ids, ids, ids]);
  const snapshots = edgeRules.filter(rule => rule.selector.id);
  assert.deepEqual(snapshots.map(rule => rule.selector.id), ids.slice(1));
  for (const [index, snapshot] of snapshots.entries()) {
    const at = compiled.sourceMap['styleRules.' + rules.indexOf(snapshot)];
    assert.deepEqual(at, compiled.sourceMap['edges.' + (index + 1)]);
  }
  assert.deepEqual(exportXmi(example).model.styleRules, rules);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws captured scalar and gradient pens at their relationship rows`, async () => {
    const result = await render(example, { renderer, metadata: false });
    assert.deepEqual(result.layout.edges.map(({ edge }) => edge.style), expected);
    assert.match(result.svg, /stroke="#358367"/);
    assert.match(result.svg, /stroke-dasharray="6 3"/);
    assert.match(result.svg, /stop-color="#9b6d25"/);
  });
}

test('the first group wins shared properties and later groups contribute disjoint properties', async () => {
  const style = '<style>\n.retention { Arrow { LineColor #358367; LineThickness 3; } }\n' +
    '.urgent { Arrow { LineColor #a45832; LineStyle 5-2; } }\n</style>\n';
  const source = style + 'object File\nobject Ledger\nFile --> Ledger <<URGENT>><<retention>>\n';
  const result = await render(source);
  assert.deepEqual(result.layout.edges[0].edge.style, { color: '#a45832', width: 3, dash: [5, 2] });
});

test('ordinary arrow defaults apply from the full sheet and leave graph edges unnamed', () => {
  const text = 'class A\nclass B\nA --> B <<file>>\n<style>\nArrow { LineColor #358367; }\n</style>\n';
  const valid = validate(text);
  assert.equal(valid.ok, true);
  assert.equal(valid.diagram.edges[0].id, undefined);
  assert.equal(valid.diagram.styleRules.length, 2);
});
