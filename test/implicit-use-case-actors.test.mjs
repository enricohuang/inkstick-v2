import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/implicit-use-case-actors.ink', import.meta.url), 'utf8');

test('implicit Use Case participants keep graphical edges and typed cases', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'use-case');
  const [verify, archive, clerk, auditor] = result.input.nodes;
  assert.deepEqual([verify.kind, archive.kind, clerk.kind, auditor.kind], ['usecase', 'usecase', 'group', 'actor']);
  assert.equal(clerk.descriptionShape, 'actor');
  assert.deepEqual(clerk.qualifiedName, ['Dispatch clerk']);
  assert.deepEqual(result.sourceMap['nodes.2.label'], { line: 4, column: 1 });
  assert.deepEqual(result.input.edges.map(({ from, to, kind }) => [from, to, kind]), [
    [clerk.id, 'Verify', 'view-connection'], ['Verify', 'Archive', 'include'],
    ['Auditor', 'Verify', 'directed-association'],
  ]);
  const xmi = exportXmi(result.input);
  assert.match(xmi.xml, /xmi:type="uml:Include"/);
  assert.doesNotMatch(xmi.xml, /name="Dispatch clerk"/);
  assert.match(xmi.xml, /name="Auditor"/);
});

test('the first visual Actor role rejects a later typed declaration at its identity', () => {
  const result = compileText('Clerk --> (Sign)\nactor Clerk');
  assert.equal(result.ok, false);
  assert.match(result.diagnostics[0].message, /earlier unspecified identity/);
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 7 });
});

test('a Package containing an Actor retains typed scope and Actor identity', () => {
  const result = compileText('package Audit {\n actor Clerk\n}\nClerk --> Sign');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'use-case');
  assert.deepEqual(result.input.nodes.map(({ id, kind, descriptionShape }) => [id, kind, descriptionShape]), [
    ['Audit', 'package', 'package'], ['Clerk', 'actor', 'actor'], ['Sign', 'group', 'actor'],
  ]);
  assert.deepEqual(result.input.nodes[1].qualifiedName, ['Audit', 'Clerk']);
  assert.equal(result.input.edges[0].kind, 'view-connection');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the inferred Actor and the explicit auditor`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="actor"/);
    assert.match(svg, /data-use-case-symbol="actor"/);
    assert.match(svg, /Dispatch clerk/);
  });
}
