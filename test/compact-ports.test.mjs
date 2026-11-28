import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames, validate } from '@inkstick/core';

const source = (block, edges = '', owner = 'component') =>
  `${owner} Yard {\n${block}\n}\n${owner} Carrier\n${edges}`;
const view = (block, edges = '', owner) => parseText(source(block, edges, owner));
const ports = model => model.nodes.find(node => node.id === 'Yard').ports;
const links = model => model.edges.map(({ from, to, kind }) => [from, to, kind]);
const compile = value => {
  const result = compileText(value, { sourceName: 'yard.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};

for (const renderer of rendererNames) {
  for (const [name, type, first, second] of [
    ['component-owned-ports', 'component', 'Yard.intake', 'Yard.dispatch'],
    ['deployment-owned-ports', 'deployment', 'Freezer.sensor', 'Freezer.report'],
  ]) test(`runs ${name} as a ${type} diagram in ${renderer}`, async () => {
    const specimen = await readFile(new URL(`../examples/${name}.ink`, import.meta.url), 'utf8');
    const model = parseText(specimen);
    assert.equal(model.type, type);
    assert.equal(model.edges[0].to, first);
    assert.equal(model.edges[1].from, second);
    const { layout, svg } = await render(specimen, { renderer });
    assert.ok(svg.includes(`data-port="${first.split('.')[1]}"`));
    assert.ok(svg.includes(`data-port="${second.split('.')[1]}"`));
    for (const [endpoint, edge, at] of [[first, layout.edges[0], -1], [second, layout.edges[1], 0]]) {
      const [owner, id] = endpoint.split('.');
      const box = layout.nodes.find(node => node.node.id === owner).ports.find(port => port.id === id);
      const point = edge.points.at(at);
      assert.ok(point.x >= box.x && point.x <= box.x + box.width);
      assert.ok(point.y >= box.y && point.y <= box.y + box.height);
    }
  });
}

test('maps plain, inbound and outbound declarations to the owning sides', () => {
  const model = view('port ordinary\nportin inbound\nportout outbound', 'Carrier --> inbound\nordinary -- outbound');
  assert.deepEqual(ports(model), [{ id: 'ordinary', side: 'east' }, { id: 'inbound', side: 'west' }, { id: 'outbound', side: 'east' }]);
  assert.deepEqual(links(model), [['Carrier', 'Yard.inbound', 'dependency'], ['Yard.ordinary', 'Yard.outbound', 'connector']]);
});

test('uses both alias orders and preserves the exact named captions', () => {
  assert.deepEqual(ports(view('portin "Original scan" as scan\nportout archive as "Signed copy"')), [
    { id: 'scan', side: 'west', label: 'Original scan' }, { id: 'archive', side: 'east', label: 'Signed copy' },
  ]);
});

test('keeps the final caption when a port is reopened with the same keyword', () => {
  const model = view('portin "First" as scan\nportin "Last" as scan', 'scan --> Carrier');
  assert.deepEqual(ports(model), [{ id: 'scan', side: 'west', label: 'Last' }]);
  assert.deepEqual(links(model), [['Yard.scan', 'Carrier', 'dependency']]);
});

test('restores an omitted caption on a same-kind reopening', () => {
  const model = view('port "First" as scan\nport scan');
  assert.deepEqual(ports(model), [{ id: 'scan', side: 'east' }]);
});

test('normalizes forward port references without retaining phantom nodes', () => {
  const model = parseText('component Carrier\nCarrier --> scan\ncomponent Yard {\n  portin scan\n}');
  assert.deepEqual(model.nodes.map(node => node.id), ['Carrier', 'Yard']);
  assert.deepEqual(links(model), [['Carrier', 'Yard.scan', 'dependency']]);
});

test('keeps the first owner for an ordinary alias reopened in another owner', () => {
  const model = parseText('component Yard {\nport scan\n}\ncomponent Carrier {\nportin scan\n}\nCarrier --> scan');
  assert.deepEqual(ports(model), [{ id: 'scan', side: 'west' }]);
  assert.equal(model.nodes[1].ports.length, 0);
  assert.deepEqual(links(model), [['Carrier', 'Yard.scan', 'dependency']]);
});

test('allocates stable canonical IDs for dotted and numeric input names', () => {
  const model = view('portin 764\nportout packet.check', 'Carrier --> 764\npacket.check --> Carrier', 'node');
  assert.deepEqual(ports(model), [
    { id: '_text_port_1', label: '764', side: 'west' }, { id: '_text_port_2', label: 'packet.check', side: 'east' },
  ]);
  assert.deepEqual(links(model), [['Carrier', 'Yard._text_port_1', 'dependency'], ['Yard._text_port_2', 'Carrier', 'dependency']]);
});

test('accepts an unaliased Unicode and quoted port identity', () => {
  const model = view('portin 温度\nportout "Checked parcel"', 'Carrier --> 温度\n"Checked parcel" --> Carrier', 'node');
  assert.deepEqual(ports(model).map(({ label }) => label), ['温度', 'Checked parcel']);
  assert.deepEqual(links(model), [['Carrier', 'Yard._text_port_1', 'dependency'], ['Yard._text_port_2', 'Carrier', 'dependency']]);
});

test('uses the currently active owning block in nested source', () => {
  const model = view('  component Gate {\n    portin scan\n  }\n  scan --> Gate', 'Carrier --> scan');
  assert.deepEqual(ports(model), []);
  const gate = model.nodes.find(node => node.id === 'Gate');
  assert.equal(gate.parent, 'Yard');
  assert.deepEqual(gate.ports, [{ id: 'scan', side: 'west' }]);
  assert.deepEqual(links(model), [['Gate.scan', 'Gate', 'dependency'], ['Carrier', 'Gate.scan', 'dependency']]);
});

test('keeps Class member rows literal', () => {
  const model = parseText('class Yard {\n  portin scan\n}\nclass Carrier\nCarrier --> scan');
  assert.equal(model.type, 'class');
  assert.deepEqual(ports(model), []);
  assert.deepEqual(model.nodes[0].attributes, ['portin scan']);
  assert.equal(model.edges[0].to, 'scan');
});

test('retains physical alias, label, side and edge locations', () => {
  const { sourceMap } = compile(source('  portin "Incoming" as scan', 'Carrier --> scan'));
  const row = (line, column) => ({ file: 'yard.ink', line, column });
  assert.deepEqual(sourceMap['nodes.0.ports.0'], row(2, 3));
  assert.deepEqual(sourceMap['nodes.0.ports.0.id'], row(2, 24));
  assert.deepEqual(sourceMap['nodes.0.ports.0.label'], row(2, 10));
  assert.deepEqual(sourceMap['nodes.0.ports.0.side'], row(2, 3));
  assert.deepEqual(sourceMap['edges.0.to'], row(5, 13));
});

test('maps included port captions to the original module', () => {
  const result = compileText('component Yard {\n!include ports.ink\n}\ncomponent Carrier\nCarrier --> scan', {
    sourceName: 'yard.ink', include: () => ({ id: 'ports.ink', source: '  portin "Incoming" as scan' }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.sourceMap['nodes.0.ports.0.id'].file, 'ports.ink');
  assert.equal(result.sourceMap['nodes.0.ports.0.label'].line, 1);
  assert.equal(result.sourceMap['nodes.0.ports.0.label'].column, 10);
});

for (const [name, value, line, column, message] of [
  ['top-level port', 'component Yard\n  port scan', 2, 3, /inside an owning element block/],
  ['empty caption identity', source('  port ""'), 2, 8, /cannot be empty/],
  ['changed keyword on the same owner', source('port scan\n  portin scan'), 3, 3, /retain its declaration kind/],
  ['later component collision', source('port scan', 'component scan'), 5, 11, /conflicts with a port alias/],
]) test(`reports the physical location of a ${name}`, () => {
  const checked = validate(value, { sourceName: 'yard.ink' });
  assert.equal(checked.ok, false);
  assert.equal(checked.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(checked.diagnostics[0].location, { file: 'yard.ink', line, column });
  assert.match(checked.diagnostics[0].message, message);
});
