import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/use-case-caption-metrics.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} preserves plain Actor and Use Case fills and fallback caption metrics`, async () => {
    const { layout, svg } = await render(example, { renderer });
    const [actor, oval] = layout.nodes;
    assert.equal(actor.height, 104);
    assert.equal(oval.height, 82);
    assert.equal(oval.width, 305);
    assert.equal(oval.headerHeight, renderer === 'inkstick' ? 51 : 49);
    assert.ok(svg.includes('#ecdcc0'), 'Actor head carries its authored fill');
    assert.ok(svg.includes('#c9dfed'), 'Use Case oval carries its authored fill');
    assert.ok(svg.includes('font-family="Inkstick CJK '), 'Caption uses bundled CJK glyphs');
    const comparison = structuredClone(example);
    comparison.nodes[1].style.fill = 'solid';
    const solid = await render(comparison, { renderer });
    const paths = (drawing) => (drawing.match(/<path\b/g) ?? []).length;
    assert.ok(paths(svg) > paths(solid.svg), 'Hachure draws an additional seeded paint path');
  });
}
