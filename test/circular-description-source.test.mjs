import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/circular-description-source.ink', import.meta.url), 'utf8');

test('the description reader preserves device, Interface and opaque Circle identities', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, descriptionShape }) => [id, kind, descriptionShape]), [
    ['Host', 'device', 'node'], ['Archive', 'provided-interface', 'interface'], ['Ready', 'group', 'circle'],
  ]);
  assert.deepEqual(result.input.edges.map(({ from, to, kind, navigation }) => [from, to, kind, navigation]), [
    ['Host', 'Archive', 'view-connection', 'target'], ['Archive', 'Ready', 'view-connection', 'target'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.1.label'], { line: 3, column: 11 });
  assert.deepEqual(result.sourceMap['nodes.2.descriptionShape'], { line: 4, column: 1 });
  const xmi = exportXmi(result.input);
  assert.match(xmi.xml, /xmi:type="uml:Interface"/);
  assert.equal(xmi.relationshipCount, 0);
});

test('Circle spelling and Interface members keep their classifier role', () => {
  const classifier = compileText('circle Service as "Receipt service"\nclass Clerk\nClerk --> Service');
  assert.ok(classifier.ok);
  assert.equal(classifier.input.type, 'class');
  assert.deepEqual([classifier.input.nodes[0].kind, classifier.input.nodes[0].interfaceNotation], ['interface', 'circle']);
  assert.deepEqual(classifier.sourceMap['nodes.0.label'], { line: 1, column: 19 });
  const declared = compileText('diagram component\ncircle Service');
  assert.ok(declared.ok);
  assert.deepEqual([declared.input.nodes[0].kind, declared.input.nodes[0].classifierSymbol], ['provided-interface', 'circle']);
  const members = compileText('package Office {\ninterface Service {\n  accept()\n}\n}');
  assert.ok(members.ok);
  assert.equal(members.input.type, 'class');
  assert.equal(members.input.nodes[1].kind, 'interface');
  assert.equal(members.input.nodes[1].operations.length, 1);
});

test('circle member bodies refuse at the opening brace', () => {
  const failed = compileText('circle Service {\n  accept()\n}');
  assert.equal(failed.ok, false);
  assert.match(failed.diagnostics[0].message, /Compact circles/);
  assert.deepEqual(failed.diagnostics[0].location, { line: 1, column: 16 });
});

for (const renderer of rendererNames) {
  test(`${renderer} draws both exterior captions from source`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="circle"/);
    assert.match(svg, /data-description-shape="interface"/);
    assert.match(svg, /Receipt archive contract/);
    assert.match(svg, /Approved for filing/);
  });
}
