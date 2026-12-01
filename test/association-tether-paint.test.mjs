import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportHtml, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/association-tether-paint.json', import.meta.url), 'utf8'));
const groupsOf = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const renderer of rendererNames) test(`attachment stroke and caption remain distinct in ${renderer}`, async () => {
  const { layout, svg } = await render(model, { renderer });
  const group = groupsOf(svg).find(g => g.hasAttribute('data-association-attachment'));
  const paths = Array.from(group.getElementsByTagName('path'));
  assert.ok(paths.length && paths.every(path => path.getAttribute('stroke') === '#008080' && path.getAttribute('stroke-dasharray') === '7 4'));
  const text = Array.from(group.getElementsByTagName('text'));
  assert.equal(text.map(node => node.textContent).join(' '), 'Shift inspection record');
  assert.ok(text.every(row => row.getAttribute('font-size') === '20' && row.getAttribute('fill') === '#800080'));
  const label = layout.associationClassLinks[0].label;
  assert.ok(label.x + label.width < layout.width && label.y + label.height < layout.height);
  assert.ok(layout.nodes.every(node => !overlaps(label, node)));
  assert.ok(layout.edges[0].labels.every(other => !overlaps(label, other)));
  assert.deepEqual([layout.edges[0].edge.from, layout.edges[0].edge.to], ['Bay', 'Seal']);
});

test('an inline tether style overrides the scoped paint and can hide the whole tether', async () => {
  const input = structuredClone(model);
  const attachment = input.edges[0].associationAttachment;
  attachment.style.color = 'olive';
  attachment.style.line = 'solid';
  const solid = await render(input);
  const group = groupsOf(solid.svg).find(g => g.hasAttribute('data-association-attachment'));
  assert.ok(Array.from(group.getElementsByTagName('path')).every(path => path.getAttribute('stroke') === '#808000' && !path.hasAttribute('stroke-dasharray')));
  attachment.style.hidden = true;
  const hidden = await render(input);
  const blank = groupsOf(hidden.svg).find(g => g.hasAttribute('data-association-attachment'));
  assert.equal(blank?.getElementsByTagName('path').length ?? 0, 0);
  assert.equal(blank?.getElementsByTagName('text').length ?? 0, 0);
  assert.deepEqual(hidden.layout.edges[0].points, solid.layout.edges[0].points);
  const html = await exportHtml(model, { overview: false });
  assert.match(html.files.find(file => file.fileName === 'classifier-Report.html').text, /Shift inspection record/);
});
