import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, parseModel, render, validateModel } from '@inkstick/core';

test('side hints position measured boxes and note leaders target the actual port across providers', async () => {
  const specimen = JSON.parse(await readFile(new URL('../examples/positioned-graph-notes.json', import.meta.url), 'utf8'));
  for (const engine of ['elk', 'graphviz']) {
    const model = parseModel({ ...specimen, layoutOptions: { engine } });
    const { layout, svg } = await render(model);
    const [owner, entry, floating] = ['Request', 'Entry', 'Policy'].map(id => layout.nodes.find(node => node.node.id === id));
    assert.ok(entry.x > owner.x + owner.width);
    assert.ok(floating.x + floating.width < owner.x);
    assert.ok(svg.includes('Review the request on arrival.'));
    assert.deepEqual(model.edges.map(edge => edge.id), ['records']);
    const leader = layout.edges.find(edge => edge.derived === 'note-attachment');
    assert.equal(leader.edge.to, 'Request.receive');
    assert.equal(leader.edge.from, 'Entry');
    assert.equal(layout.edges.filter(edge => edge.derived === 'note-attachment').length, 1);
    const [port] = owner.ports;
    assert.deepEqual(leader.points.at(-1), { x: port.x + port.width, y: port.y + port.height / 2 });
  }
});

test('positioned notes follow view visibility and export model references without a derived UML edge', async () => {
  const model = diagram('component').node('component', 'Owner')
    .note('First', 'One', { attachment: { of: 'Owner' } })
    .note('Second', 'Two', { attachment: { of: 'First', position: 'top' } }).build();
  assert.deepEqual(model.nodes[1].attachment, { of: 'Owner', position: 'right', floating: false });
  const xmi = exportXmi(model);
  assert.equal(xmi.commentCount, 2);
  assert.equal(xmi.relationshipCount, 0);
  assert.match(xmi.xml, /annotatedElement="[^"]+"/);
  for (const action of ['hide', 'remove']) {
    const output = await render({ ...model, viewRules: [{ action, area: 'element', selector: { kind: 'id', value: 'Owner' } }] });
    assert.doesNotMatch(output.svg, /data-kind="note"/);
    assert.doesNotMatch(output.svg.match(/<desc[^>]*>[\s\S]*?<\/desc>/)[0], /One|Two/);
    assert.equal(output.layout.nodes.length, action === 'hide' ? 3 : 0);
  }
  const invalid = validateModel({ type: 'class', nodes: [
    { kind: 'note', id: 'First', attachment: { of: 'Second' } },
    { kind: 'note', id: 'Second', attachment: { of: 'First' } },
  ] });
  assert.ok(invalid.diagnostics.some(item => item.code === 'note-attachment-cycle'));
});
