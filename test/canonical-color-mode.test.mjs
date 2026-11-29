import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  ColorModeSchema, colorModes, extractDiagramMetadata, render, rendererNames, svgToImageMap, svgToPng, validate,
} from '@inkstick/core';

const example = JSON.parse(readFileSync(new URL('../examples/canonical-color-mode.json', import.meta.url)));
const attributes = ['fill', 'stroke', 'stop-color', 'data-inkstick-hover'];

test('color mode is an optional canonical enumeration', () => {
  assert.deepEqual(colorModes, ['color', 'monochrome', 'reverse']);
  assert.ok(ColorModeSchema.safeParse('reverse').success);
  assert.equal(validate({ ...example, colorMode: 'gray' }).ok, false);
  const { colorMode, ...ordinary } = example;
  assert.equal(validate(ordinary).diagram.colorMode, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} projects paint after layout and preserves alpha, geometry and links`, async () => {
    const { colorMode, ...input } = example;
    const options = { renderer };
    const ordinary = await render(input, options);
    assert.equal((await render({ ...input, colorMode: 'color' }, options)).svg, ordinary.svg);
    for (const mode of ['monochrome', 'reverse']) {
      const model = { ...input, colorMode: mode };
      const projected = await render(model, { ...options, metadata: true });
      assert.deepEqual(projected.layout, ordinary.layout);
      assert.deepEqual([projected.width, projected.height], [ordinary.width, ordinary.height]);
      const root = new DOMParser().parseFromString(projected.svg, 'image/svg+xml').documentElement;
      assert.equal(root.getAttribute('data-color-mode'), mode);
      const elements = [root, ...Array.from(root.getElementsByTagName('*'))];
      const values = elements.flatMap(el => attributes.map(name => el.getAttribute(name)).filter(value => /^#[0-9a-f]{6,8}$/.test(value ?? '')));
      assert.ok(values.length > 10);
      assert.ok(values.every(value => value.slice(1, 3) === value.slice(3, 5) && value.slice(3, 5) === value.slice(5, 7)));
      assert.ok(values.includes(mode === 'reverse' ? '#a6a6a680' : '#59595980'));
      assert.ok(values.includes(mode === 'reverse' ? '#b3b3b3' : '#4c4c4c'));
      assert.ok(values.includes(mode === 'reverse' ? '#6a6a6a' : '#959595'));
      const links = svgToImageMap(projected.svg).areas.map(area => area.href);
      assert.deepEqual(links, ['https://example.org/seals']);
      const png = svgToPng(projected.svg);
      assert.equal(png.readUInt32BE(16), projected.width);
      assert.equal(png.readUInt32BE(20), projected.height);
      assert.deepEqual(extractDiagramMetadata(png).model, validate(model).diagram);
    }
  });
}
