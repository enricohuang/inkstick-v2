import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames, StyleRuleSchema, StyleSelectorSchema } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-boundary-selectors.json', import.meta.url), 'utf8'));

test('a workflow scope is available on graph boundaries and their caption roles', () => {
  for (const scope of ['lane', 'partition']) {
    for (const target of ['node', 'node-header', 'node-member', 'node-stereotype', 'node-header-fill']) {
      const selector = { target, workflowScope: scope };
      assert.equal(StyleSelectorSchema.safeParse(selector).success, true, target);
      assert.equal(StyleRuleSchema.safeParse({ selector, style: {} }).success, true, target);
    }
    for (const target of ['edge', 'element', 'note', 'participant-stereotype', 'qualifier']) {
      const selector = { target, workflowScope: scope };
      assert.equal(StyleRuleSchema.safeParse({ selector, style: {} }).success, false, target);
    }
  }
});

test('arranged lanes and nested partitions receive independently measured text and paint', async () => {
  const source = { ...example, nodes: example.nodes.map(node => node.id === 'archive'
    ? { ...node, headerTextStyle: { color: '#675187' } } : node) };
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(source, { renderer });
    const nodes = new Map(layout.nodes.map(row => [row.node.id, row]));
    assert.equal(nodes.get('dispatch').node.style.background, '#eef5fb');
    assert.equal(nodes.get('check').node.style.background, '#fff4dc');
    assert.equal(nodes.get('inspect').node.style?.background, undefined);
    assert.equal(nodes.get('check').node.parent, 'dispatch');
    assert.equal(layout.edges[0].edge.from, 'inspect');
    assert.equal(layout.edges[0].edge.to, 'record');
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const caption = phrase => Array.from(document.getElementsByTagName('text')).find(node => node.textContent === phrase);
    for (const [label, color] of [['Dispatch', '#16468d'], ['Archive', '#675187'], ['Crate check', '#7f3d16']])
      assert.equal(caption(label).getAttribute('fill'), color, label);
  }
});
