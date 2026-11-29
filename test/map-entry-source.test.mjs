import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/map-entry-source.ink', import.meta.url), 'utf8');
const ends = ({ from, to, fromEntry, toEntry }) => [from, to, fromEntry, toEntry];

test('source selectors travel with the semantic ends after reversing an arrow', () => {
  const result = compileText(example);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(ends), [
    ['Desk', 'Ledger', undefined, 'intake'],
    ['Ledger', 'Batches', 'released', 'weekend'],
    ['Batches', 'Desk', 'priority', undefined],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.toEntry'], { line: 11, column: 18 });
  assert.deepEqual(result.sourceMap['edges.1.fromEntry'], { line: 12, column: 9 });
  assert.deepEqual(result.sourceMap['edges.2.fromEntry'], { line: 13, column: 19 });
});

test('scoped aliases and Unicode keys select only the exact declared row', () => {
  const source = [
    'package Depot {', '  map Hub {', '    入口.zone-1 => Dock 4', '  }', '}',
    'object Parcel', '  Depot.Hub::入口.zone-1 --> Parcel', '  Depot.Hub::入口.Zone-1 --> Parcel',
    '  Parcel <-- Depot.Hub::入口.zone-1 : scan',
  ].join('\n');
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(ends), [
    ['Hub', 'Parcel', '入口.zone-1', undefined], ['Hub', 'Parcel', undefined, undefined],
    ['Hub', 'Parcel', '入口.zone-1', undefined],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.fromEntry'], { line: 7, column: 14 });
  assert.deepEqual(result.sourceMap['edges.2.fromEntry'], { line: 9, column: 25 });
  assert.equal(result.input.edges[2].label, 'scan');
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-notation-noop', { line: 8, column: 14 }],
  ]);
});

test('a right-hand Map key keeps captions and style classes separate', () => {
  const source = ['map Ledger {', '  入庫.key => Ready', '}', 'object Desk',
    'Desk "one" --> Ledger::入庫.key : handoff',
    'Desk --> Ledger::入庫.key [[https://example.com/handoff]] <<dispatch>> : track',
  ].join('\n');
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(ends), [
    ['Desk', 'Ledger', undefined, '入庫.key'], ['Desk', 'Ledger', undefined, '入庫.key'],
  ]);
  assert.equal(result.input.edges[0].label, 'handoff');
  assert.equal(result.input.edges[1].label, 'track');
  assert.equal(result.input.edges[1].link.href, 'https://example.com/handoff');
  assert.deepEqual(result.input.edges[1].styleClasses, ['dispatch']);
});

test('a keyed Map reference cannot infer a declaration and requires an unquoted source alias', () => {
  const declaration = 'map Ledger {\n intake => Ready\n}\nobject Desk';
  for (const [source, message, line, column] of [
    ['Ledger::intake --> Desk\n' + declaration, /earlier classifier identity/, 2, 5],
    [declaration + '\n"Ledger"::intake --> Desk', /cannot be quoted/, 5, 9],
    [declaration + '\nLedger::"" --> Desk', /needs whitespace before/, 5, 7],
    [declaration + '\nLedger::pick up --> Desk', /Expected a graph relationship arrow/, 5, 14],
  ]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line, column });
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} renders row anchors from compact Map source`, async () => {
    const { layout, svg } = await render(parseText(example), { renderer, metadata: false });
    assert.equal(layout.edges.length, 3);
    assert.match(svg, /Ledger::released directed-association Batches::weekend/);
    for (const { edge, points } of layout.edges) {
      for (const [end, point] of [['from', points[0]], ['to', points.at(-1)]]) {
        const key = edge[end + 'Entry'];
        if (key === undefined) continue;
        const owner = layout.nodes.find(({ node }) => node.id === edge[end]);
        const row = owner.mapTable.rows.find(row => row.key === key);
        const center = owner.y + owner.headerHeight + row.offset + row.height / 2;
        assert.ok(Math.abs(point.y - center) < 0.02);
      }
    }
  });
}
