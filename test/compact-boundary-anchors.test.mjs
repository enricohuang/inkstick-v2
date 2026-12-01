import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, render, rendererNames, validateModel } from '@inkstick/core';

test('container declarations lower to owned visual anchors and preserve the written arrow', () => {
  const owners = ['package', 'rectangle', 'cloud', 'folder', 'card', 'database', 'artifact', 'frame', 'file',
    'queue', 'storage', 'stack', 'hexagon', 'action', 'process'];
  for (const owner of owners) {
    const result = compileText([
      'component Cart', `${owner} Area {`, '  portin "Drop point" as intake', '  portout ready',
      '}', 'Cart --> intake : Transfer', 'ready <-- Cart',
    ].join('\n'));
    assert.equal(result.ok, true, `${owner} ${JSON.stringify(result.diagnostics)}`);
    assert.equal(validateModel(result.input).ok, true, owner);
    const areaIndex = result.input.nodes.findIndex(node => node.id === 'Area');
    const area = result.input.nodes[areaIndex];
    assert.equal(result.input.type, ['package', 'rectangle'].includes(owner) ? 'component' : 'deployment');
    assert.deepEqual(area.ports, [
      { id: 'intake', label: 'Drop point', side: 'west', notation: 'boundary' },
      { id: 'ready', side: 'east', notation: 'boundary' },
    ]);
    assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to, edge.kind, edge.navigation]), [
      ['Cart', 'Area.intake', 'view-connection', 'target'], ['Area.ready', 'Cart', 'view-connection', 'source'],
    ]);
    assert.deepEqual([result.sourceMap[`nodes.${areaIndex}.ports.0.notation`].line,
      result.sourceMap[`nodes.${areaIndex}.ports.0.notation`].column], [3, 3]);
  }
});

test('global redeclarations retain visual ownership and reject a new port keyword', () => {
  const source = 'package Bay {\n  portin gate\n}\nfolder Tray {\n  portin "Final gate" as gate\n}\ncomponent Cart\nCart --> gate';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.nodes.find(node => node.id === 'Bay').ports,
    [{ id: 'gate', side: 'west', notation: 'boundary', label: 'Final gate' }]);
  assert.deepEqual(compiled.input.nodes.find(node => node.id === 'Tray').ports, []);
  assert.equal(compiled.input.edges[0].to, 'Bay.gate');
  const collision = compileText(source.replace('portin "Final gate"', 'portout "Final gate"'));
  assert.equal(collision.ok, false);
  assert.equal(collision.diagnostics[0].location.line, 5);
  assert.match(collision.diagnostics[0].message, /retain its declaration kind/);
});

test('formal Component and Node ports preserve their existing dependency roles', () => {
  for (const owner of ['component', 'node']) {
    const result = compileText(`${owner} Area {\n  portin intake\n}\ncomponent Cart\nCart --> intake`);
    assert.equal(result.ok, true);
    assert.equal(validateModel(result.input).ok, true);
    assert.equal(result.input.nodes[0].ports[0].notation, undefined);
    assert.equal(result.input.edges[0].kind, 'dependency');
  }
});

test('native classifier sheets need an earlier mixing directive and keep member port rows literal', () => {
  const source = 'class Request\nrectangle Bay {\n  portin intake\n}\nRequest --> intake';
  const missing = compileText(source);
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].location.line, 3);
  assert.match(missing.diagnostics[0].message, /require allowmixing/);
  const late = compileText(`${source}\nallowmixing`);
  assert.equal(late.ok, false);
  assert.equal(late.diagnostics[0].location.line, 6);
  const enabled = compileText(`allow_mixing\n${source}`);
  assert.equal(enabled.ok, true);
  assert.equal(validateModel(enabled.input).ok, true);
  const explicit = compileText(`diagram class\n${source}`);
  assert.equal(explicit.ok, true);
  assert.equal(explicit.input.edges[0].to, 'Bay.intake');
  const members = compileText('class Request {\n  portin intake\n}');
  assert.equal(members.ok, true);
  assert.equal(members.input.nodes[0].ports.length, 0);
  assert.equal(members.input.nodes[0].attributes[0], 'portin intake');
});

test('the specimen intake source renders its outer and inner connections locally', async () => {
  const input = await readFile(new URL('../examples/compact-boundary-anchors.ink', import.meta.url), 'utf8');
  const parsed = compileText(input);
  assert.equal(parsed.ok, true);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(parsed.input, { renderer });
    const area = layout.nodes.find(node => node.node.id === 'Bay');
    const [anchor] = area.ports;
    assert.equal(layout.edges[0].points.at(-1).x, anchor.x);
    assert.equal(layout.edges[1].points[0].x, anchor.x + anchor.width);
    assert.match(svg, /data-port-owner="Bay" data-port="drop"/);
    assert.match(svg, /Record the specimen ID/);
  }
});

test('qualified boundary operands resolve through their full scope in arrows and notes', async () => {
  const input = await readFile(new URL('../examples/qualified-boundary-anchors.ink', import.meta.url), 'utf8');
  for (const source of [input, input.replace('namespaceSeparator ::', 'namespaceSeparator .').replaceAll('"Hub::Station::drop"', 'Hub.Station.drop')]) {
    const parsed = compileText(source);
    assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
    assert.equal(validateModel(parsed.input).ok, true);
    assert.deepEqual(parsed.input.nodes.filter(node => node.kind !== 'note').map(node => node.id), ['Cart', 'Hub', 'Station']);
    assert.equal(parsed.input.edges[0].to, 'Station.drop');
    assert.equal(parsed.input.nodes.find(node => node.kind === 'note').attachment.of, 'Station.drop');
  }
  const wrongOwner = compileText(input.replace('note right of "Hub::Station::drop"', 'note right of "Station::drop"'));
  assert.equal(wrongOwner.ok, false);
  assert.match(wrongOwner.diagnostics[0].message, /Unknown note target/);
});

test('a mixed Component and Use Case sheet keeps both roles in the Deployment view', async () => {
  const source = await readFile(new URL('../examples/boundary-intake-review.ink', import.meta.url), 'utf8');
  const parsed = compileText(source);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics));
  assert.equal(parsed.input.type, 'deployment');
  assert.equal(validateModel(parsed.input).ok, true);
  assert.deepEqual(parsed.input.nodes.map(node => [node.id, node.kind]), [
    ['Approve', 'usecase'], ['Intake', 'component'], ['ReviewArea', 'group'],
  ]);
  assert.deepEqual(parsed.input.edges.map(edge => [edge.kind, edge.from, edge.to]), [
    ['view-connection', 'Intake', 'ReviewArea.intake'], ['view-connection', 'ReviewArea.intake', 'Approve'],
  ]);
  for (const renderer of rendererNames) {
    const result = await render(parsed.input, { renderer });
    assert.match(result.svg, /data-port-owner="ReviewArea" data-port="intake"/);
    assert.match(result.svg, /Approve dispatch/);
  }
});

test('explicit State routes keep visual captions while native missing mixing points at the port', () => {
  for (const shape of ['rectangle', 'card']) {
    const source = `state Waiting\n${shape} Station {\n  portin drop\n}\nWaiting --> drop : receive [signed copy]`;
    const explicit = compileText(`diagram state\n${source}`);
    assert.equal(explicit.ok, true, JSON.stringify(explicit.diagnostics));
    assert.equal(validateModel(explicit.input).ok, true);
    assert.deepEqual(explicit.input.nodes.find(node => node.id === 'Station').ports,
      [{ id: 'drop', side: 'west', notation: 'boundary' }]);
    const [edge] = explicit.input.edges;
    assert.deepEqual([edge.kind, edge.from, edge.to, edge.label, edge.guard],
      ['view-connection', 'Waiting', 'Station.drop', 'receive [signed copy]', undefined]);
    const native = compileText(source);
    assert.equal(native.ok, false);
    assert.deepEqual([native.diagnostics[0].location.line, native.diagnostics[0].location.column], [3, 3]);
    assert.match(native.diagnostics[0].hint, /allowmixing/);
  }
});
