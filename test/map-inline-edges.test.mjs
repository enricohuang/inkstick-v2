import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/map-inline-edges.ink', import.meta.url), 'utf8');

test('linked Map rows span both columns and retain the source of each endpoint', () => {
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes[2].mapEntries, [
    { key: 'first scan' }, { key: 'request' }, { key: 'station', value: 'Loading bay 7' },
  ]);
  assert.deepEqual(result.input.edges.map(({ kind, from, to, fromEntry, style, layout }) => [
    kind, from, to, fromEntry, style.line, layout.direction,
  ]), [
    ['dependency', 'Checklist', 'Label', 'first scan', 'solid', 'right'],
    ['dependency', 'Checklist', 'Manifest', 'request', 'solid', 'down'],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.fromEntry'], { line: 5, column: 3 });
  assert.deepEqual(result.sourceMap['edges.0.layout'], { line: 5, column: 14 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 5, column: 18 });
});

test('a value can replace the cell while declared links keep the key', () => {
  const result = compileText([
    'package North {', '  object Parcel', '}', 'map Dispatch {',
    '  window *---> North.Parcel', '  window *--> Dispatch', '  window => Tomorrow',
    '}',
  ].join('\n'));
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.find(node => node.id === 'Dispatch').mapEntries, [{ key: 'window', value: 'Tomorrow' }]);
  assert.deepEqual(result.input.edges.map(({ to, fromEntry, layout }) => [to, fromEntry, layout]), [
    ['Parcel', 'window', { direction: 'down', priority: 'normal', length: 3 }],
    ['Dispatch', 'window', { direction: 'right', priority: 'normal' }],
  ]);
  assert.deepEqual(result.diagnostics.map(({ code, location, endLocation }) => [code, location, endLocation]), [
    ['text-notation-noop', { line: 6, column: 3 }, { line: 6, column: 9 }],
    ['text-notation-noop', { line: 7, column: 3 }, { line: 7, column: 9 }],
  ]);
});

test('a Map row link reports invalid and undeclared aliases at the target', () => {
  for (const [from, message] of [
    ['map Ledger {\n  pickup *-> Desk\n}\nobject Desk', /Desk.*has not been declared/],
    ['object "Desk name"\nmap Ledger {\n  pickup *-> "Desk name"\n}', /Expected a declared element alias/],
  ]) {
    const result = compileText(from);
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: from.startsWith('map') ? 2 : 3, column: 14 });
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} draws inline keyed links from the measured Map rows`, async () => {
    const model = parseText(source);
    const { layout, svg } = await render(model, { renderer, metadata: false });
    const panel = layout.nodes.find(({ node }) => node.id === 'Checklist');
    assert.equal(layout.edges.length, 2);
    for (const { edge, points } of layout.edges) {
      const row = panel.mapTable.rows.find(row => row.key === edge.fromEntry);
      assert.equal(row.valueRows, undefined);
      assert.ok(Math.abs(points[0].y - (panel.y + panel.headerHeight + row.offset + row.height / 2)) < 0.02);
      assert.ok(Math.min(Math.abs(points[0].x - panel.x), Math.abs(points[0].x - panel.x - panel.width)) < 0.02);
    }
    assert.match(svg, /Checklist::first scan dependency Label/);
  });
}
