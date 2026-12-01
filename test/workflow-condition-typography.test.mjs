import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-condition-typography.json', import.meta.url), 'utf8'));

test('condition outlines and external captions reserve the authored font metrics', async () => {
  for (const renderer of rendererNames) {
    const styled = await render(example, { renderer });
    const plain = await render({ ...example, styleRules: undefined }, { renderer });
    const condition = result => result.layout.nodes.find(node => node.node.id === 'review');
    assert.ok(condition(styled).width > condition(plain).width);
    assert.ok(condition(styled).header.every(row => row.width + 32 <= condition(styled).width));
    const caption = styled.layout.annotations.find(node => node.node === 'archive');
    assert.equal(caption.role, 'condition-caption');
    assert.equal(caption.styledRows[0].appearance.style.color, '#5d1239');
    assert.equal(caption.styledRows[0].appearance.size, 21);
    assert.ok(caption.width > 100);
    assert.deepEqual(styled.layout.edges.map(({ edge }) => [edge.from, edge.to]),
      plain.layout.edges.map(({ edge }) => [edge.from, edge.to]));
  }
});

test('both renderers draw the measured condition face and keep edge guards independent', async () => {
  for (const renderer of rendererNames) {
    const rendered = await render(example, { renderer });
    const doc = new DOMParser().parseFromString(rendered.svg, 'image/svg+xml');
    const labels = new Map(Array.from(doc.getElementsByTagName('text')).map(element => [element.textContent, element]));
    const decision = rendered.layout.nodes.find(node => node.node.id === 'review');
    assert.equal(decision.header.map(row => row.text).join(' '), 'Inspect delivery seal?');
    assert.ok(decision.header.length > 1);
    const samples = [...decision.header.map(row => [row.text, '26', '#274867']), ['Send to archive queue', '21', '#5d1239']];
    for (const [caption, size, color] of samples) {
      const element = labels.get(caption);
      assert.ok(element, caption);
      assert.equal(element.getAttribute('font-family'), 'Inkstick Mono');
      assert.equal(element.getAttribute('font-size'), size);
      assert.equal(element.getAttribute('fill'), color);
    }
    assert.notEqual(labels.get('[verified]').getAttribute('font-size'), '26');
  }
});
