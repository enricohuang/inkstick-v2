import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-action-typography.json', import.meta.url), 'utf8'));

test('ordinary, timed and guarded steps reserve independent measured space', async () => {
  const baseline = { ...example, nodes: example.nodes.map(({ headerTextStyle, ...node }) => node), styleRules: undefined };
  for (const renderer of rendererNames) {
    const plain = await render(baseline, { renderer });
    const styled = await render(example, { renderer });
    const placed = (result, id) => result.layout.nodes.find(node => node.node.id === id);
    const pause = placed(styled, 'pause');
    assert.ok(placed(styled, 'request').width > placed(plain, 'request').width);
    assert.ok(pause.headerHeight > placed(plain, 'pause').headerHeight);
    assert.ok(pause.header.every(row => row.width + 22 <= pause.width));
    assert.deepEqual(styled.layout.edges.map(({ edge }) => [edge.from, edge.to]),
      plain.layout.edges.map(({ edge }) => [edge.from, edge.to]));
  }
});

test('both renderers use resolved caption text styles on Activity and Flowchart bodies', async () => {
  const textRows = svg => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    return new Map(Array.from(doc.getElementsByTagName('text')).map(element => [element.textContent, element]));
  };
  const flowchart = {
    type: 'flowchart', nodes: [{ id: 'receipt', kind: 'document', label: 'Pickup receipt', headerTextStyle: { size: 25 } }],
  };
  for (const renderer of rendererNames) {
    const rows = textRows((await render(example, { renderer })).svg);
    for (const [label, size, fill] of [['Request release', '23', '#365676'],
      ['Let the seal set', '27', '#5d1239'], ['Two hours', '27', '#5d1239']]) {
      const row = rows.get(label);
      assert.equal(row.getAttribute('font-family'), 'Inkstick Mono');
      assert.equal(row.getAttribute('font-size'), size);
      assert.equal(row.getAttribute('fill'), fill);
    }
    assert.notEqual(rows.get('[ready]').getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(textRows((await render(flowchart, { renderer })).svg).get('Pickup receipt').getAttribute('font-size'), '25');
  }
});
