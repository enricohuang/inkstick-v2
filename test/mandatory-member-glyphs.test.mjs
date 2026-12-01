import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { parseDiagram, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/mandatory-member-glyphs.json', import.meta.url), 'utf8'));

test('mandatory fields use a separate measured dot while retaining visibility and multiplicity', async () => {
  const model = parseDiagram(source);
  assert.equal(model.nodes[0].attributes[0].multiplicity, '1');
  assert.equal(model.nodes[0].attributes[1].visibility, 'protected');
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(model, { renderer });
    const [seal, warehouse, delivery] = layout.nodes.find(({ node }) => node.id === 'Register').compartments[0];
    assert.equal(seal.glyph.style.background, 'plum');
    assert.equal(warehouse.glyph.style.color, 'navy');
    assert.equal(warehouse.glyph.envelope, 19);
    assert.equal(warehouse.text, '# warehouse');
    assert.equal(delivery.glyph.metadata['data-visibility-icon'], 'public');
    assert.equal(layout.nodes.find(({ node }) => node.id === 'Log').compartments[0][0].text, '*entry');
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const dots = Array.from(document.getElementsByTagName('g')).filter(node => node.hasAttribute('data-mandatory-icon'));
    assert.equal(dots.length, 2);
    assert.ok(dots.every(dot => dot.parentNode?.getAttribute('href') === 'https://example.org/receiving'));
  }
});

test('mandatory marker paint and visibility-specific paint have independent selectors', async () => {
  const model = parseDiagram({ type: 'class', styleRules: [
    { selector: { target: 'visibility-icon' }, style: { color: 'red' } },
    { selector: { target: 'visibility-icon', visibility: 'public' }, style: { background: 'teal' } },
  ], nodes: [{ id: 'Counter', kind: 'class', attributes: [{ name: 'ticket', mandatory: true, visibility: 'public' }] }] });
  const { layout } = await render(model);
  const row = layout.nodes[0].compartments[0][0];
  assert.equal(row.glyph.style.color, 'red');
  assert.equal(row.glyph.style.background, '#000000');
  assert.equal(row.text, '+ ticket');
});

test('a single raw star marks a row while a Creole list or escaped star stays literal', async () => {
  const model = parseDiagram({ type: 'class', textFormat: 'creole', nodes: [{ id: 'Register', kind: 'class',
    attributes: ['* arrival seal', '** service list', '\\* literal star'] }] });
  const { layout, svg } = await render(model);
  const rows = layout.nodes[0].compartments[0];
  assert.equal(rows[0].text, 'arrival seal');
  assert.equal(rows[0].glyph.metadata['data-mandatory-icon'], 'true');
  assert.equal(rows[1].structured, true);
  assert.equal(rows[2].glyph, undefined);
  assert.equal([...svg.matchAll(/data-mandatory-icon=/g)].length, 1);
});
