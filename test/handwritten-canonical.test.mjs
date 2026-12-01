import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/handwritten-class.json', import.meta.url), 'utf8'));
const readSvg = source => new DOMParser().parseFromString(source, 'image/svg+xml');
const getNodes = (svg, attribute, value) => Array.from(readSvg(svg).getElementsByTagName('g'))
  .find(group => group.getAttribute(attribute) === value);
const paths = group => Array.from(group.getElementsByTagName('path')).map(path => path.getAttribute('d'));

test('handwritten default pen changes outlines while an explicit pen and layout stay fixed', async () => {
  const plain = { ...example, exportOptions: { handwritten: false } };
  for (const renderer of rendererNames) {
    const [sketch, smooth] = await Promise.all([
      render(example, { renderer, metadata: true }), render(plain, { renderer, metadata: true }),
    ]);
    assert.deepEqual(sketch.layout, smooth.layout);
    assert.notDeepEqual(paths(getNodes(sketch.svg, 'data-node', 'Cargo')), paths(getNodes(smooth.svg, 'data-node', 'Cargo')));
    const outline = svg => paths(getNodes(svg, 'data-node', 'Seal'));
    assert.deepEqual(outline(sketch.svg), outline(smooth.svg));
    assert.equal(extractDiagramMetadata(sketch.svg).model.exportOptions.handwritten, true);
    assert.equal(extractDiagramMetadata(smooth.svg).model.exportOptions.handwritten, false);
    assert.equal((await render(example, { renderer, metadata: true })).svg, sketch.svg);
  }
});

test('canonical children inherit default roughness while keeping explicit child overrides', async () => {
  const child = { ...example, exportOptions: undefined };
  const parent = { type: 'class', textFormat: 'creole', nodes: [{ id: 'Report', kind: 'class', label: '<diagram:Sketch>' }],
    exportOptions: { handwritten: true }, subdiagrams: { Sketch: { diagram: child } } };
  const explicitlySmooth = { ...parent, subdiagrams: { Sketch: { diagram: { ...child, exportOptions: { handwritten: false } } } } };
  const resource = svg => Array.from(readSvg(svg).getElementsByTagName('*'))
    .flatMap(element => Array.from(element.attributes)).find(attribute => attribute.value.startsWith('data:image/svg+xml;base64,')).value;
  for (const renderer of rendererNames) {
    const [inherited, explicit, omitted] = await Promise.all([
      render(parent, { renderer }), render(explicitlySmooth, { renderer }),
      render({ ...parent, exportOptions: { handwritten: false } }, { renderer }),
    ]);
    assert.notEqual(resource(inherited.svg), resource(explicit.svg));
    assert.equal(resource(omitted.svg), resource(explicit.svg));
    assert.equal(child.exportOptions, undefined);
  }
});
