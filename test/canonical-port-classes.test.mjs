import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, PortSchema, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/canonical-port-classes.json', import.meta.url), 'utf8'));

test('canonical port class rules style measured captions and preserve endpoint direction', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer, metadata: true });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const ports = Array.from(xml.getElementsByTagName('g')).filter(row => row.getAttribute('data-port-owner') === 'Gateway');
    for (const [id, label, fill, size] of [
      ['Dock','Dock inlet','#dbf5ed','19'], ['Queue','Receipt outlet','#fff7db','14'],
    ]) {
      const painted = ports.find(row => row.getAttribute('data-port') === id);
      assert.ok(Array.from(painted.getElementsByTagName('path')).some(row => row.getAttribute('fill') === fill));
      const [text] = Array.from(painted.getElementsByTagName('text'));
      assert.equal(text.textContent, label);
      assert.equal(text.getAttribute('font-size'), size);
    }
    assert.deepEqual(drawing.layout.edges.map(row => [row.edge.from, row.edge.to]), [['Gateway.Dock','Courier']]);
    const roundTrip = extractDiagramMetadata(drawing.svg).model.nodes[0].ports;
    assert.deepEqual(roundTrip.map(row => row.styleClasses), [['intake'],['dispatch']]);
  }
});

test('an exact class match is independent of a stereotype with the same spelling', async () => {
  const model = structuredClone(example);
  model.nodes[0].ports[0].styleClasses = ['Intake'];
  model.nodes[0].ports[0].stereotype = 'intake';
  const drawing = await render(model);
  const [dock, queue] = drawing.layout.nodes.find(row => row.node.id === 'Gateway').ports;
  assert.equal(dock.style?.background, undefined);
  assert.equal(queue.style.background, '#fff7db');
  assert.equal(PortSchema.safeParse({ id:'Dock', styleClasses:[] }).success, false);
  assert.equal(PortSchema.safeParse({ id:'Dock', styleClasses:[''] }).success, true);
});
