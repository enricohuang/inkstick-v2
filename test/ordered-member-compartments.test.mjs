import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, MemberCompartmentSchema, parseModel, render, renderText, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/ordered-classifier-compartments.json', import.meta.url), 'utf8'));

test('canonical ordered member rows, names, separator gaps and links use one measured box', async () => {
  const { id, label, kind, ...fields } = example.nodes[0];
  const model = diagram('class', { title: example.title }).class(id, label, fields).build();
  assert.deepEqual(model, parseModel(example));
  assert.equal(MemberCompartmentSchema.parse({}).separator, 'solid');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const [node] = layout.nodes;
    assert.deepEqual(node.compartmentViews.map(view => view.separator), ['none', 'dotted', 'double', 'solid']);
    assert.deepEqual(node.compartments[1].map(row => row.key), ['memberCompartments.1.title', 'memberCompartments.1.rows.0']);
    assert.match(svg, /data-member-separator="double"/);
    assert.match(svg, /href="https:\/\/example.org\/dispatch\/verify"/);
    assert.ok(svg.indexOf('Tracking fields') < svg.indexOf('Audit operations'));
  }
  const { text } = await renderText(model);
  assert.match(text, /Tracking fields/);
  assert.match(text, /Audit operations/);
});

test('ordered rows preserve default classifiers and identify conflicting body or multiplicity sources', async () => {
  const node = example.nodes[0];
  const conflict = validateModel({ ...example, nodes: [{ ...node, attributes: ['code: String'] }] });
  assert.ok(conflict.diagnostics.some(item => item.code === 'member-compartment-conflict'));
  const invalid = validateModel({ ...example, nodes: [{ ...node, memberCompartments: [{ rows: [
    { kind: 'attribute', member: { name: 'code', multiplicity: '3..1' } },
  ] }] }] });
  assert.ok(invalid.diagnostics.some(item => item.path === 'nodes.0.memberCompartments.0.rows.0.member.multiplicity'));
  const masked = await render({ ...example, viewRules: [{ action: 'hide', area: 'members', selector: { kind: 'id', value: 'Record' } }] });
  assert.ok(masked.layout.nodes[0].compartments.flat().every(row => !row.key.startsWith('memberCompartments.')));
  assert.ok(masked.layout.nodes[0].compartments.flat().some(row => row.key === 'constraints.0'));
});
