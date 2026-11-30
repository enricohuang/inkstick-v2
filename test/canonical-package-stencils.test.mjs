import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, exportXmi, packageStyles, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/package-stencil-views.json', import.meta.url), 'utf8'));
const shapes = svg => [...svg.matchAll(/data-description-shape="([^\"]+)"/g)].map(match => match[1]);

test('visible Package stencil choices retain UML owners and relationship ends', async () => {
  assert.deepEqual(packageStyles, ['package', 'node', 'rectangle', 'folder', 'frame', 'cloud', 'database', 'card']);
  const model = parseDiagram(source);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    assert.deepEqual(shapes(svg), ['folder', 'cloud', 'database']);
    assert.deepEqual(layout.nodes.map(({ node }) => [node.id, node.kind, node.parent]), model.nodes.map(node => [node.id, node.kind, node.parent]));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.kind, edge.from, edge.to]), [['dependency', 'LoanDesk', 'Inventory']]);
    assert.equal(model.nodes.find(node => node.id === 'LoanDesk').descriptionShape, undefined);
  }
});

test('the Package cascade selects a stencil on just the matching owners', async () => {
  const model = diagram('class', { styleRules: [{ selector: { target: 'element' }, style: { packageStyle: 'folder' } },
    { selector: { target: 'node', kind: 'package', id: 'Inventory' }, style: { packageStyle: 'frame' } }] })
    .package('LoanDesk', 'Tool loans', { style: { packageStyle: 'cloud' } }).package('Inventory')
    .class('Desk', 'Check-out desk', { parent: 'LoanDesk' }).connect('LoanDesk', 'Inventory', 'dependency').build();
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    assert.deepEqual(shapes(svg).sort(), ['cloud', 'frame']);
    assert.equal(layout.nodes.find(({ node }) => node.id === 'Desk').node.style?.packageStyle, undefined);
    assert.equal(layout.edges[0].edge.style?.packageStyle, undefined);
  }
});

test('changing a Package stencil leaves semantic XMI byte-for-byte equal', () => {
  const standard = structuredClone(source);
  for (const node of standard.nodes) if (node.style) delete node.style.packageStyle;
  assert.equal(exportXmi(source, { metadata: false }).xml, exportXmi(standard, { metadata: false }).xml);
});
