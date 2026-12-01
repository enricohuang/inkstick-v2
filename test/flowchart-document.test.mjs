import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames, renderText, validate } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/flowchart-document.json', import.meta.url), 'utf8'));

test('Flowchart document nodes work through canonical JSON and the builder', () => {
  const { type, nodes, edges, ...options } = example;
  const builder = diagram(type, options);
  for (const { kind, id, label, ...paint } of nodes) builder.node(kind, id, label, paint);
  for (const { from, to, kind } of edges) builder.connect(from, to, kind);
  assert.deepEqual(builder.build(), parseDiagram(example));
  const wrongFamily = validate({ type: 'class', nodes: [example.nodes[1]], edges: [] });
  assert.equal(wrongFamily.ok, false);
  assert.ok(wrongFamily.diagnostics.some(row => row.code === 'notation'));
});

test('the document curve clears its text and receives the outgoing flow', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(example, { renderer });
    const document = layout.nodes.find(row => row.node.id === 'Release');
    const path = layout.edges.find(row => row.edge.from === 'Release').points;
    assert.ok(path[0].y < document.y + document.height - 8);
    assert.ok(path[0].y > document.y + document.height - 25);
    assert.ok(path.at(-1).y > path[0].y);
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const node = Array.from(xml.getElementsByTagName('g')).find(group => group.getAttribute('data-node') === 'Release');
    assert.equal(node.getAttribute('data-kind'), 'document');
    const paths = Array.from(node.getElementsByTagName('path'));
    assert.ok(paths.some(part => part.getAttribute('fill') === '#f5deb3' && /C(?=[\s\d.-])/.test(part.getAttribute('d'))));
    assert.ok(paths.some(part => part.getAttribute('stroke') === '#000080' && part.getAttribute('stroke-width') === '2'));
    assert.deepEqual(Array.from(node.getElementsByTagName('text'), element => element.textContent),
      ['Prepare release slip', 'Record the seal']);
  }
  assert.match((await renderText(example)).text, /Prepare release slip/);
});
