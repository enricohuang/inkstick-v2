import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/association-tether-interfaces.json', import.meta.url), 'utf8'));
const groupsOf = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));

for (const renderer of rendererNames) test(`attachment interface glyphs occupy measured apertures in ${renderer}`, async () => {
  const { layout, svg } = await render(source, { renderer });
  const groups = groupsOf(svg);
  const tether = groups.find(group => group.hasAttribute('data-association-attachment'));
  const glyphs = Array.from(tether.getElementsByTagName('g')).filter(group => group.hasAttribute('data-association-interface'));
  assert.deepEqual(glyphs.map(group => [group.getAttribute('data-association-interface'), group.getAttribute('data-interface-kind')]),
    [['source', 'required'], ['middle', 'provided'], ['target', 'provided']]);
  assert.ok(Array.from(glyphs[1].getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#f5deb3'));
  const placed = layout.associationClassLinks[0];
  assert.ok(placed.interfaceGlyphs.every((glyph, index, all) => index === 0 || all[index - 1].end < glyph.start));
  assert.ok(placed.interfaceGlyphs.every(glyph => glyph.bounds.x + glyph.bounds.width < layout.width));
  assert.equal(layout.interfaceGlyphs?.length ?? 0, 0);
  assert.deepEqual([layout.edges[0].edge.from, layout.edges[0].edge.to], ['Dock', 'Reader']);
  assert.match(tether.textContent, /seal archive/);
});

test('a width-zero tether keeps independent glyphs and a hidden attachment conceals them', async () => {
  const model = structuredClone(source);
  model.edges[0].associationAttachment.style.width = 0;
  const clearShaft = await render(model);
  assert.equal(groupsOf(clearShaft.svg).filter(group => group.hasAttribute('data-association-interface')).length, 3);
  model.edges[0].associationAttachment.style.hidden = true;
  assert.doesNotMatch((await render(model)).svg, /data-association-interface=/);
});
