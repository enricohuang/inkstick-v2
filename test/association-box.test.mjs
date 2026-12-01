import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportHtml, exportXmi, inkstickXmiNamespace, parseDiagram, render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/association-box.json', import.meta.url), 'utf8'));
const near = (a, b) => Math.abs(a - b) < 0.01;
const pointOnBorder = ({ x, y }, box) =>
  (near(x, box.x) || near(x, box.x + box.width)) && y >= box.y && y <= box.y + box.height ||
  (near(y, box.y) || near(y, box.y + box.height)) && x >= box.x && x <= box.x + box.width;

test('the builder preserves a presentation attachment and validates its separate box identity', () => {
  const builder = diagram('class', { title: model.title });
  for (const node of model.nodes) builder.node(node.kind, node.id, node.label);
  const { from, to, kind, ...options } = model.edges[0];
  builder.connect(from, to, kind, options);
  assert.deepEqual(builder.build(), parseDiagram(model));
  const missing = { ...model, edges: [{ ...model.edges[0], associationAttachment: { node: 'Outside' } }] };
  assert.ok(validateModel(missing).diagnostics.some(row => row.code === 'association-attachment-node'
    && row.path === 'edges.0.associationAttachment.node' && row.hint));
});

for (const renderer of rendererNames) test(`Object links meet the attachment box in ${renderer}`, async () => {
  const objects = { type: 'object', nodes: model.nodes.map(node => ({ ...node, kind: 'object' })),
    edges: model.edges.map(edge => ({ ...edge, kind: 'link' })) };
  const { svg, layout } = await render(objects, { renderer });
  assert.match(svg, /data-association-attachment="Record" data-association="Check"/);
  const [edge] = layout.edges;
  const [box] = layout.associationClassLinks;
  assert.deepEqual([edge.edge.from, edge.edge.to, edge.edge.kind], ['Parcel', 'Scan', 'link']);
  assert.ok(edge.points.some(point => near(point.x, box.points[0].x) && near(point.y, box.points[0].y)));
  assert.ok(pointOnBorder(box.points.at(-1), layout.nodes.find(node => node.node.id === 'Record')));
  const stripped = await render({ ...objects, viewRules: [{ action: 'remove', selector: { kind: 'id', value: 'Record' } }] }, { renderer });
  assert.doesNotMatch(stripped.svg, /data-association-attachment/);
  assert.equal(stripped.layout.edges.length, 1);
});

test('XMI metadata and the HTML catalog retain a presentation attachment', async () => {
  const xmi = exportXmi(model, { metadata: true });
  assert.ok(xmi.diagnostics.some(row => row.code === 'xmi-association-attachment'));
  const xml = new DOMParser().parseFromString(xmi.xml, 'application/xml');
  const metadata = xml.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata')[0];
  const edge = JSON.parse(metadata.getAttribute('model')).edges[0];
  assert.deepEqual(edge.associationAttachment, { node: 'Record' });
  assert.equal(edge.associationClass, undefined);
  const result = await exportHtml(model, { overview: false });
  const record = result.files.find(file => file.fileName === 'classifier-Record.html');
  assert.match(record.text, /checked by/);
  assert.match(record.text, /data-reference="Record"/);
});
