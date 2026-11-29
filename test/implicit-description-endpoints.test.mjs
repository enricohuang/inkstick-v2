import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/implicit-description-endpoints.ink', import.meta.url), 'utf8');

test('a bare Description endpoint receives an opaque Interface face inside its first scope', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Record', 'package', undefined, 'package'], ['Folder', 'group', 'Record', 'folder'],
    ['Pending', 'group', 'Record', 'interface'], ['Records', 'component', undefined, undefined],
  ]);
  assert.deepEqual(result.input.edges.map(({ from, to, kind }) => [from, to, kind]), [
    ['Folder', 'Pending', 'view-connection'], ['Pending', 'Records', 'view-connection'],
  ]);
  assert.equal(result.sourceMap['nodes.2.descriptionShape'], undefined);
  const xmi = exportXmi(result.input);
  assert.equal(xmi.packageCount, 1);
  assert.equal(xmi.relationshipCount, 0);
  assert.doesNotMatch(xmi.xml, /xmi:type="uml:Interface"/);
});

test('Description endpoints keep their first role and locate incompatible later declarations', () => {
  const text = 'label Review\nReview --> Archive\nfile "Signed copies" as Archive';
  const failed = compileText(text);
  assert.equal(failed.ok, false);
  assert.match(failed.diagnostics[0].message, /earlier unspecified identity of "Archive"/);
  assert.deepEqual(failed.diagnostics[0].location, { line: 3, column: 25 });
  const ordered = compileText('Start --> Done\nlabel Review');
  assert.ok(ordered.ok);
  assert.deepEqual(ordered.input.nodes.map(node => node.id), ['Review', 'Start', 'Done']);
});

test('explicit Component and Class readers keep their declared implicit kinds', () => {
  for (const [header, kind] of [['component', 'component'], ['class', 'class']]) {
    const result = compileText(`diagram ${header}\nSender --> Archive`);
    assert.ok(result.ok);
    assert.deepEqual(result.input.nodes.map(node => node.kind), [kind, kind]);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the implicit Interface and its exterior caption`, async () => {
    const { svg, layout } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="interface"/);
    assert.match(svg, /Pending/);
    assert.equal(layout.nodes.find(node => node.node.id === 'Pending').descriptionTop, 48);
  });
}
