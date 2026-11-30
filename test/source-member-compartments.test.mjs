import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render, validate } from '@inkstick/core';

test('compact classifiers preserve written member order across titled and untitled sections', async () => {
  const source = await readFile(new URL('../examples/source-member-compartments.ink', import.meta.url), 'utf8');
  const node = parseText(source).nodes[0];
  assert.deepEqual(node.memberCompartments.map(group => [group.separator, group.title, group.rows.map(row =>
    [row.kind, typeof row.member === 'string' ? row.member : row.member.name])]), [
    ['none', undefined, [['attribute', 'reference'], ['operation', 'release']]],
    ['dotted', 'Tracking', [['attribute', 'receipt']]],
    ['double', 'Audit', [['operation', 'reviews']]],
    ['thin', 'Notes', [['attribute', 'Store a copy for reconciliation']]],
    ['solid', 'Archive', [['operation', 'archive'], ['operation', 'recover']]],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.deepEqual(layout.nodes[0].compartmentViews.map(view => view.separator),
      ['none', 'dotted', 'double', 'thin', 'solid']);
    assert.match(svg, /data-member-separator="double"/);
  }
  const unclosed = parseText('class Record {\n .. not a title -\n --\n}').nodes[0];
  assert.equal(unclosed.memberCompartments[0].rows[0].member, '.. not a title -');
  assert.equal(unclosed.memberCompartments[1].title, undefined);
});

test('relocated members keep validation columns, relative links and include origins', async () => {
  const invalid = validate('class Catalog {\n  .. Fields ..\n  -rows: Row [3..1]\n}');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].path, 'nodes.0.memberCompartments.1.rows.0.member.multiplicity');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 3, column: 15 });

  const source = 'skinparam topurl https://example.org/\nclass Record {\n  .. Checks ..\n  +run() [[[run.html]]]\n}';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.sourceMap['nodes.0.memberCompartments.1.separator'], { line: 3, column: 3 });
  const key = 'nodes.0.memberCompartments.1.rows.0.member.link';
  assert.equal(compiled.sourceMap[key].line, 4);
  assert.equal(compiled.sourceMap[key + '.baseUrl'].line, 4);
  assert.equal(compiled.sourceMap['nodes.0.operations.0'], undefined);
  assert.deepEqual(parseText(source).nodes[0].memberCompartments[1].rows[0].member.link, { href: 'run.html', baseUrl: '' });

  const include = createMemoryIncludeResolver({ 'extra.iuml': '  .. Inspection ..\n  +review()' });
  const opened = await compileTextAsync('class Record {\n  +open()\n!include extra.iuml\n}', { include });
  assert.equal(opened.ok, true, JSON.stringify(opened.diagnostics));
  const at = opened.sourceMap['nodes.0.memberCompartments.1.rows.0.member'];
  assert.deepEqual([at.file, at.line, at.column], ['extra.iuml', 2, 3]);
});
