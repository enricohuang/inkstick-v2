import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, validate } from '@inkstick/core';

test('member notes receive the painted row on the authored side in both renderers', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/member-note-receptions.json', import.meta.url), 'utf8'));
  const short = source.nodes[0].memberCompartments[1].rows[1].member;
  short.parameters = ['receipt: SignedReceipt', 'options: ' + 'LongAuditConfiguration'.repeat(5)];
  source.nodes[2].attachment.member = 'audit(receipt: SignedReceipt,';
  source.nodes[0].templateParameters = ['T'];
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(source, { renderer });
    const owner = layout.nodes.find(node => node.node.id === 'Dispatch');
    assert.equal(owner.ports.length, 0);
    const right = layout.edges.find(edge => edge.edge.from === 'Audit');
    const left = layout.edges.find(edge => edge.edge.from === 'Reference');
    assert.equal(right.derived, 'note-attachment');
    assert.equal(right.edge.to, owner.node.id);
    const targetRow = 'memberCompartments.1.rows.1';
    const index = owner.compartments.findIndex(rows => rows.some(row => row.key === targetRow));
    const previous = owner.compartmentViews.slice(0, index).reduce((sum, view) => sum + view.height, owner.headerHeight);
    const rows = owner.compartments[index];
    const preceding = rows.slice(0, rows.findIndex(row => row.key === targetRow)).reduce((sum, row) => sum + (row.height ?? 26), 0);
    const band = rows.filter(row => row.key === targetRow);
    assert.ok(band.length > 1);
    const rowHeight = band.reduce((sum, row) => sum + (row.height ?? 26), 0);
    assert.equal(right.points.at(-1).y, owner.y + previous + 12 + preceding + rowHeight / 2);
    assert.equal(right.points.at(-1).x, owner.x + owner.width - 20);
    assert.equal(left.points.at(-1).x, owner.x);
    assert.ok(left.points.at(-1).y < right.points.at(-1).y);
    const callout = layout.nodes.find(node => node.node.id === 'Audit');
    assert.deepEqual(right.points[0], callout.notePointer.tip);
  }
  const carrier = exportXmi(source, { dialect: 'argo' });
  assert.equal(carrier.model.edges.length, 0);
  assert.match(carrier.xml, /UML:Comment/);
});

test('case-sensitive first-match selectors respect hidden rows and note chains', async () => {
  const model = diagram('class').class('Record', 'Record', { attributes: ['- code', '+ codeText'] })
    .note('Selected', 'First match', { attachment: { of: 'Record', member: 'code' } })
    .note('Child', 'Clarification', { attachment: { of: 'Selected' } }).build();
  assert.equal((await render(model)).layout.nodes.length, 3);
  const hidden = { ...model, viewRules: [{ action: 'hide', selector: { kind: 'all' }, area: 'attributes', visibility: 'private' }] };
  assert.deepEqual((await render(hidden)).layout.nodes.map(node => node.node.id), ['Record']);
  const absent = structuredClone(model);
  absent.nodes[1].attachment.member = 'CODE';
  const missing = await render(absent);
  assert.deepEqual(missing.layout.nodes.map(node => node.node.id), ['Record']);
  assert.ok(missing.diagnostics.some(item => item.code === 'note-member-unresolved' && item.severity === 'warning'));
  absent.nodes[1].attachment.position = 'top';
  assert.equal(validate(absent).ok, false);
  assert.ok(validate(absent).diagnostics.some(item => item.code === 'note-member-side'));
});
