import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseDiagram, render, rendererNames, validate } from '@inkstick/core';

const input = JSON.parse(readFileSync(new URL('../examples/compact-namespace-views.json', import.meta.url), 'utf8'));

test('builder and JSON keep independent namespace layout and display separator options', () => {
  const builder = diagram('class', { namespaceLayout: 'compact', namespaceDisplaySeparator: '::' }).class('Manifest');
  assert.equal(builder.toJSON().namespaceLayout, 'compact');
  assert.equal(builder.toJSON().namespaceDisplaySeparator, '::');
  for (const value of ['', 'line\nbreak', 'a'.repeat(65)]) {
    const result = validate({ ...input, namespaceDisplaySeparator: value });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(row => row.path === 'namespaceDisplaySeparator'));
  }
});

for (const renderer of rendererNames) {
  test(renderer + ' compacts the measured drawing and keeps qualified model identity and XMI ownership', async () => {
    const model = parseDiagram(input);
    const original = structuredClone(model);
    const compact = await render(model, { renderer, metadata: false });
    const nested = await render({ ...input, namespaceLayout: 'nested' }, { renderer, metadata: false });
    assert.equal(nested.layout.nodes.length, 5);
    assert.equal(compact.layout.nodes.length, 3);
    const frame = compact.layout.nodes.find(({ node }) => node.kind === 'package');
    assert.equal(frame.node.id, 'Bay');
    assert.equal(frame.node.label, 'Fleet :: Inbound :: North Bay');
    assert.deepEqual(frame.node.style, { background: '#e5f2fa', color: '#68495e' });
    const drawing = new DOMParser().parseFromString(compact.svg, 'image/svg+xml');
    const captions = Array.from(drawing.getElementsByTagName('text')).map(node => node.textContent);
    assert.ok(captions.includes('Fleet :: Inbound :: North Bay'));
    for (const child of compact.layout.nodes.filter(({ node }) => node.parent === 'Bay')) {
      assert.ok(child.x >= frame.x);
      assert.ok(child.x + child.width <= frame.x + frame.width);
      assert.ok(child.y >= frame.y + frame.headerHeight);
    }
    assert.deepEqual(model, original);
    const xmi = exportXmi(model);
    const packet = new DOMParser().parseFromString(xmi.xml, 'application/xml');
    const metadata = Array.from(packet.getElementsByTagName('UML:TaggedValue'))
      .find(value => value.getAttribute('tag') === 'inkstick');
    const namespaces = JSON.parse(metadata.getAttribute('value')).omittedNodes;
    assert.deepEqual(namespaces.map(({ id, parent }) => [id, parent]),
      [['Fleet', undefined], ['Inbound', 'Fleet'], ['Bay', 'Inbound']]);
    assert.deepEqual(xmi.model.nodes.map(node => node.id), ['Fleet', 'Inbound', 'Bay', 'Manifest', 'Arrival']);
  });

  test(renderer + ' keeps referenced or hidden ancestors independent of the merged frame', async () => {
    const referenced = await render({
      ...input,
      nodes: [...input.nodes, { id: 'Outside', kind: 'class' }],
      edges: [...input.edges, { from: 'Fleet', to: 'Outside', kind: 'dependency' }],
    }, { renderer, metadata: false });
    assert.ok(referenced.layout.nodes.some(({ node }) => node.id === 'Fleet' && node.label !== 'Fleet :: Inbound :: North Bay'));
    const hidden = await render({
      ...input, viewRules: [{ action: 'hide', selector: { kind: 'id', value: 'Fleet' } }],
    }, { renderer, metadata: false });
    assert.ok(!hidden.svg.includes('data-node="Fleet"'));
    assert.ok(!hidden.svg.includes('Fleet :: Inbound'));
    assert.ok(hidden.svg.includes('Inbound :: North Bay'));
  });
}
