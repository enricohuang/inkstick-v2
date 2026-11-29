import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/business-description-source.ink', import.meta.url), 'utf8');

test('Use Case source separates slash contours, scoped names and UML relationships', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'use-case');
  assert.deepEqual(result.input.nodes.map(({ id, kind, descriptionShape }) => [id, kind, descriptionShape]), [
    ['Records', 'actor', 'actor-business'], ['Desk', 'package', 'package'],
    ['Approve', 'usecase', 'usecase-business'], ['Record', 'usecase', 'usecase'],
  ]);
  assert.deepEqual(result.input.nodes[2].qualifiedName, ['Desk', 'Approve']);
  assert.deepEqual(result.sourceMap['nodes.0.descriptionShape'], { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.2.descriptionShape'], { line: 4, column: 21 });
  assert.deepEqual(result.input.edges.map(({ kind }) => kind), ['include', 'directed-association']);
  const xmi = exportXmi(result.input);
  assert.match(xmi.xml, /xmi:type="uml:Actor"/);
  assert.match(xmi.xml, /xmi:type="uml:Include"/);
});

test('slash endpoints retain their first role and direction through repeated shorthand', () => {
  const result = compileText('(Close)/ <-- :Clerk:/\n:Clerk: --> (Close)');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(node => node.descriptionShape), ['usecase-business', 'actor-business']);
  assert.deepEqual(result.input.edges.map(({ from, to }) => [from, to]), [['Clerk', 'Close'], ['Clerk', 'Close']]);
  assert.deepEqual(result.sourceMap['nodes.0.descriptionShape'], { line: 1, column: 8 });
  const different = compileText('actor/ Clerk\nactor Clerk');
  assert.equal(different.ok, false);
  assert.deepEqual(different.diagnostics[0].location, { line: 2, column: 7 });
  const afterOrdinary = compileText(':Clerk: --> (Close)/\nactor/ Clerk');
  assert.equal(afterOrdinary.ok, false);
  assert.deepEqual(afterOrdinary.diagnostics[0].location, { line: 2, column: 8 });
  const afterImplicit = compileText('usecase/ Close\nClerk --> Close\nactor/ Clerk');
  assert.equal(afterImplicit.ok, false);
  assert.match(afterImplicit.diagnostics[0].message, /earlier unspecified identity/);
});

test('a lone Business Actor opens a graphical Deployment connection', () => {
  const result = compileText(':Auditor:/ -right-> Counter');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]),
    [['actor', 'actor-business'], ['group', 'actor']]);
  assert.equal(result.input.edges[0].kind, 'view-connection');
  const activity = compileText(':File receipt / acknowledgement;');
  assert.ok(activity.ok, JSON.stringify(activity.diagnostics));
  assert.equal(activity.input.type, 'activity');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws both native business slash contours`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-business-actor-slash="true"/);
    assert.match(svg, /data-business-usecase-slash="true"/);
    assert.match(svg, /Records supervisor/);
  });
}
