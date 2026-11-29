import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, layoutGraph, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';

const program = link => `class Depot\nclass Route\n${link}`;
const relation = link => parseText(program(link)).edges[0];

test('infers a Class diagram from a bare qualified connection', () => {
  const model = parseText('Depot [Bay] - Route');
  assert.equal(model.type, 'class');
  assert.deepEqual(model.nodes.map(({ id, kind }) => [id, kind]), [['Depot', 'class'], ['Route', 'class']]);
  assert.equal(model.edges[0].sourceQualifierLabel, 'Bay');
});

test('stores a right qualifier separately from the relationship caption', () => {
  const edge = relation('Depot -- [arrival window] Route : connects');
  assert.equal(edge.sourceQualifierLabel, undefined);
  assert.equal(edge.targetQualifierLabel, 'arrival window');
  assert.equal(edge.label, 'connects');
});

test('keeps two qualifier captions and their associated end multiplicities', () => {
  const edge = relation('Depot [bay: BayCode] "1" -- "0..1" [dispatch window] Route');
  assert.equal(edge.sourceQualifierLabel, 'bay: BayCode');
  assert.equal(edge.targetQualifierLabel, 'dispatch window');
  assert.equal(edge.sourceMultiplicity, '1');
  assert.equal(edge.targetMultiplicity, '0..1');
  assert.equal(edge.sourceQualifiers, undefined);
});

test('keeps both qualifier captions on their owners through a reversed directed arrow', () => {
  const edge = relation('Depot [bay] <-- [slot] Route');
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.sourceQualifierLabel, edge.targetQualifierLabel, edge.layout.direction],
    ['Route', 'Depot', 'directed-association', 'slot', 'bay', 'up']);
});

test('retains whole-part ownership when the composition mark is on the right', () => {
  const edge = relation('Depot [bay] --* [slot] Route');
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.sourceQualifierLabel, edge.targetQualifierLabel],
    ['Route', 'Depot', 'composition', 'slot', 'bay']);
});

test('keeps typed endpoint IDs for a dependency with a display qualifier', () => {
  const edge = relation('Depot [bay] ..> Route');
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.sourceQualifierLabel], ['Depot', 'Route', 'dependency', 'bay']);
});

test('selects written directions independently of stable endpoints and preserves longer shafts', () => {
  for (const [arrow, direction] of [['-r->', 'right'], ['-le->', 'left'], ['-down->', 'down'], ['-u->', 'up']]) {
    const edge = relation(`Depot [bay] ${arrow} Route`);
    assert.deepEqual(edge.layout, { direction });
    assert.deepEqual([edge.from, edge.to], ['Depot', 'Route']);
  }
  const longer = compileText(program('Depot [bay] ---> Route'));
  assert.ok(longer.ok);
  assert.deepEqual(longer.input.edges[0].layout, { direction: 'down', priority: 'normal', length: 3 });
  assert.deepEqual(longer.sourceMap['edges.0.layout.length'], { line: 3, column: 13 });
  assert.deepEqual(relation('Depot [bay] <-r- Route').layout, { direction: 'left' });
});

test('lowers an Object link with a qualifier caption', () => {
  const model = parseText('object Dock\nobject Van\nDock [station] -- Van');
  assert.equal(model.type, 'object');
  assert.deepEqual([model.edges[0].kind, model.edges[0].sourceQualifierLabel], ['link', 'station']);
});

test('retains a self association with independent written end captions', () => {
  const edge = relation('Depot [origin] -- [destination] Depot');
  assert.deepEqual([edge.from, edge.to, edge.sourceQualifierLabel, edge.targetQualifierLabel, edge.layout.direction],
    ['Depot', 'Depot', 'origin', 'destination', 'right']);
});

test('locates the physical qualifier contents and each display row', () => {
  const source = program('  Depot [first\\nsecond] -- Route');
  const result = compileText(source, { sourceName: 'routes.ink' });
  assert.equal(result.ok, true);
  assert.equal(result.input.edges[0].sourceQualifierLabel, 'first\nsecond');
  const row = source.split('\n')[2];
  assert.deepEqual(result.sourceMap['edges.0.sourceQualifierLabel'], { file: 'routes.ink', line: 3, column: row.indexOf('first') + 1 });
  assert.deepEqual(result.sourceMap['edges.0.sourceQualifierLabel.$display.1'], { file: 'routes.ink', line: 3, column: row.indexOf('second') + 1 });
});

test('attaches semantic relationship tips to both measured qualifier boxes', async () => {
  const diagram = parseText(program('Depot [bay identifier] <-r- [connection window] Route'));
  const layout = await layoutGraph(diagram);
  const from = layout.qualifiers.find(qualifier => qualifier.end === 'from');
  const to = layout.qualifiers.find(qualifier => qualifier.end === 'to');
  const points = layout.edges[0].points;
  assert.deepEqual([from.owner, from.side, to.owner, to.side], ['Route', 'west', 'Depot', 'east']);
  assert.deepEqual(points[0], { x: from.x, y: from.y + from.height / 2 });
  assert.deepEqual(points.at(-1), { x: to.x + to.width, y: to.y + to.height / 2 });
});

test('applies a ClassAttribute font qualifier to its owner across a reversed arrow', async () => {
  const source = 'skinparam classAttributeFontName<<tagged>> Monospaced\nclass Depot <<Tagged>>\nclass Route\nDepot [SourceMark] <-- [TargetMark] Route';
  const svg = await renderSvg(source);
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const fonts = Object.fromEntries(Array.from(document.getElementsByTagName('text'))
    .map(text => [text.textContent, text.getAttribute('font-family')]));
  assert.equal(fonts.SourceMark, 'Inkstick Mono');
  assert.equal(fonts.TargetMark, 'Kalam');
});

test('locates empty, unmatched and nested qualifier brackets', () => {
  for (const [source, column] of [['Depot [] -- Route', 7], ['Depot [bay -- Route', 7], ['Depot [bay [nested]] -- Route', 12]]) {
    const result = validate(program(source), { sourceName: 'routes.ink' });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { file: 'routes.ink', line: 3, column });
  }
});

test('locates an unknown arrow direction inside a qualified connection', () => {
  const link = 'Depot [bay] -upper-> Route';
  const result = validate(program(link));
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: link.indexOf('upper') + 1 });
});

test('distinguishes bracketed component endpoints from Class qualifiers', () => {
  const model = parseText('[Depot] - [Route]');
  assert.equal(model.type, 'component');
  assert.equal(model.edges[0].sourceQualifierLabel, undefined);
  const result = validate('component Depot\ncomponent Route\nDepot [bay] -- Route');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 7 });
});

test('renders the compact qualified route in each shipped drawing style', async () => {
  const source = await readFile(new URL('../examples/association-qualifiers.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const svg = await renderSvg(source, { renderer });
    assert.match(svg, /data-qualifier-owner="Depot" data-qualifier-end="from"/);
    assert.match(svg, /data-qualifier-owner="Route" data-qualifier-end="to"/);
    assert.match(svg, /bay: BayCode/);
    assert.match(svg, /dispatch window/);
  }
});
