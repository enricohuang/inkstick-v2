import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseDiagram, render, rendererNames } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/hidden-package-frame.json', import.meta.url), 'utf8'));
function ownerGroup(svg, id) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  return Array.from(doc.getElementsByTagName('g')).find(group => group.getAttribute('data-node') === id);
}

test('hiding a Package frame leaves child placement and a virtual reception', async () => {
  const model = parseDiagram(input);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const frame = ownerGroup(svg, 'Counter');
    assert.equal(frame.getElementsByTagName('path').length, 0);
    assert.equal(frame.textContent.trim(), '');
    assert.equal(ownerGroup(svg, 'Loan').getAttribute('data-kind'), 'class');
    const owner = layout.nodes.find(({ node }) => node.id === 'Counter');
    const child = layout.nodes.find(({ node }) => node.id === 'Loan');
    assert.equal(owner.header.length, 0);
    assert.equal(child.node.parent, owner.node.id);
    assert.ok(child.x >= owner.x && child.x + child.width <= owner.x + owner.width);
    assert.ok(child.y >= owner.y && child.y + child.height <= owner.y + owner.height);
    const [{ edge, points }] = layout.edges;
    assert.deepEqual([edge.from, edge.to], ['Counter', 'Records']);
    assert.ok(points.length >= 2);
  }
});

test('shared Package frame settings allow an explicit visible override', async () => {
  const styleRules = [{ selector: { target: 'element' }, style: { packageFrame: false } }];
  const model = diagram('class', { styleRules }).package('Hidden').package('Visible', 'Shown package', { style: { packageFrame: true } })
    .class('Member', 'Owned member', { parent: 'Hidden' }).connect('Hidden', 'Visible', 'dependency').build();
  const { svg } = await render(model);
  assert.equal(ownerGroup(svg, 'Hidden').textContent.trim(), '');
  assert.match(ownerGroup(svg, 'Visible').textContent, /Shown package/);
});

test('hidden frame selection leaves semantic Package XMI and ends unchanged', () => {
  const visible = structuredClone(input);
  delete visible.nodes[0].style.packageFrame;
  assert.equal(exportXmi(input, { metadata: false }).xml, exportXmi(visible, { metadata: false }).xml);
});
