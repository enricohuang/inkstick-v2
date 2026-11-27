import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { parseDiagram, render, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/circulation-ends.json', import.meta.url)));
const byEdge = (image, id) => image.layout.edges.find(item => item.edge.id === id);
const svg = image => new DOMParser().parseFromString(image.svg, 'image/svg+xml');
const groups = document => [...Array.from(document.getElementsByTagName('g'))];
const square = ({ x, y, width, height }, { x: otherX, y: otherY, width: otherWidth, height: otherHeight }) =>
  x < otherX + otherWidth && otherX < x + width && y < otherY + otherHeight && otherY < y + height;

test('canonical ends keep roles, multiplicity and independent terminal facts', () => {
  const diagram = parseDiagram(sample);
  assert.deepEqual(diagram.edges[0].sourceEndLabels, { primary: 'collection', secondary: '1' });
  assert.deepEqual(diagram.edges[0].endAdornments.source, { navigation: 'non-navigable', wholePart: 'aggregation' });
  assert.equal(diagram.edges[1].targetMultiplicity, '0..*');
  assert.equal(validateModel({
    ...sample,
    edges: [{ ...sample.edges[0], endAdornments: { source: { navigation: 'navigable' } } }],
  }).ok, false);
});

test('both renderer backends draw navigation and the diamond in separate strokes', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(sample, { renderer });
    const all = groups(svg(image));
    const holdings = all.find(group => group.getAttribute('data-edge') === 'holdings');
    assert.equal(holdings.getAttribute('data-source-marker'), 'diamond');
    assert.equal(holdings.getAttribute('data-source-companion-marker'), 'non-navigable');
    assert.equal(holdings.getAttribute('data-target-marker'), 'open');
    assert.deepEqual(groups(holdings)
      .filter(group => group.hasAttribute('data-association-mark'))
      .map(group => [group.getAttribute('data-association-mark'), group.getAttribute('data-mark'), group.getElementsByTagName('path').length > 0]),
    [['source', 'diamond', true], ['source', 'non-navigable', true], ['target', 'open', true]]);
    const labels = all.filter(group => group.getAttribute('data-label-edge') === 'holdings');
    assert.deepEqual(labels.map(group => [group.getAttribute('data-edge-label'), group.textContent.trim()]),
      [['source-primary', 'collection'], ['source-secondary', '1'],
        ['target-primary', 'catalogued volume'], ['target-secondary', '0..*']]);
  }
});

test('a target composition can coexist with its own arrow and a source cross', async () => {
  const model = structuredClone(sample);
  model.edges[0].endAdornments = {
    source: { navigation: 'non-navigable' },
    target: { navigation: 'navigable', wholePart: 'composition' },
  };
  const image = await render(model);
  const edge = groups(svg(image)).find(group => group.getAttribute('data-edge') === 'holdings');
  assert.equal(edge.getAttribute('data-source-marker'), 'non-navigable');
  assert.equal(edge.getAttribute('data-target-marker'), 'diamond-filled');
  assert.equal(edge.getAttribute('data-target-companion-marker'), 'open');
});

test('end captions stay clear of each other and the classifiers in four directions', async () => {
  for (const direction of ['up', 'down', 'left', 'right']) {
    const image = await render({ ...sample, direction });
    const item = byEdge(image, 'holdings');
    const captions = image.layout.edges.flatMap(edge => edge.labels);
    for (const [index, label] of captions.entries()) {
      assert.ok(label.x >= 0 && label.y >= 0);
      assert.ok(label.x + label.width <= image.layout.width);
      assert.ok(label.y + label.height <= image.layout.height);
      assert.ok(captions.slice(index + 1).every(other => !square(label, other)));
      assert.ok(image.layout.nodes.every(node => !square(label, node)));
    }
    assert.deepEqual([item.edge.from, item.edge.to], ['Library', 'Book']);
  }
});

test('a self-loop and a parallel relationship keep separate caption slots', async () => {
  const holdings = sample.edges[0];
  const loop = { ...holdings, id: 'replacement', from: 'Book', to: 'Book', label: 'replacement' };
  const imports = { ...holdings, id: 'imports', label: 'imports' };
  const image = await render({ ...sample, edges: [holdings, imports, loop] });
  for (const id of ['holdings', 'imports', 'replacement']) {
    const placed = byEdge(image, id);
    assert.ok(placed.points.length >= 2);
    assert.deepEqual(placed.labels.filter(label => label.position !== 'center').map(label => label.position),
      ['source-primary', 'source-secondary', 'target-primary', 'target-secondary']);
  }
  const annotations = image.layout.edges.flatMap(edge => edge.labels.filter(label => label.position !== 'center'));
  for (const [i, label] of annotations.entries()) {
    assert.ok(annotations.slice(i + 1).every(other => !square(label, other)));
  }
});

test('the backend measures long captions and keeps generated strokes seed-stable', async () => {
  const model = structuredClone(sample);
  const role = 'Qualified circulation compartment with a reserved title '.repeat(10).trim();
  model.edges[0].sourceEndLabels.primary = role;
  for (const renderer of ['inkstick', 'excalidraw']) {
    const first = await render({ ...model, seed: 71 }, { renderer });
    const repeat = await render({ ...model, seed: 71 }, { renderer });
    const changed = await render({ ...model, seed: 72 }, { renderer });
    assert.equal(first.svg, repeat.svg);
    assert.notEqual(first.svg, changed.svg);
    const primary = byEdge(first, 'holdings').labels.find(label => label.position === 'source-primary');
    assert.ok(primary.lines.length > 1);
    assert.equal(primary.lines.join(' '), role);
    assert.ok(primary.x + primary.width <= first.layout.width && primary.y + primary.height <= first.layout.height);
  }
});
