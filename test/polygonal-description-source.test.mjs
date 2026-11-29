import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/polygonal-description-source.ink', import.meta.url), 'utf8');

test('polygonal source separates simple scope silhouettes and typed Node identities', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Intake', 'group', undefined, 'action'], ['Audit', 'group', undefined, 'process'],
    ['Handoff', 'group', undefined, 'hexagon'], ['Archive', 'device', undefined, 'node'],
    ['Register', 'execution-environment', 'Archive', 'node'],
  ]);
  assert.deepEqual(result.input.nodes[4].qualifiedName, ['Archive', 'Register']);
  assert.deepEqual(result.sourceMap['nodes.4.descriptionShape'], { line: 6, column: 3 });
  assert.deepEqual(result.sourceMap['nodes.4.label'], { line: 6, column: 8 });
  const packet = exportXmi(result.input);
  assert.match(packet.xml, /xmi:type="uml:ExecutionEnvironment"/);
  assert.equal(packet.relationshipCount, 0);
});

for (const [shape, brace] of [['action', 20], ['process', 21], ['hexagon', 21]]) {
  test(`${shape} supports scoped Class notation and locates compact bodies`, () => {
    const parsed = compileText(`class Clerk\n${shape} Statement {\n}\nClerk --> Statement`);
    assert.ok(parsed.ok);
    assert.equal(parsed.input.type, 'class');
    assert.equal(parsed.input.nodes[1].descriptionShape, shape);
    assert.equal(parsed.input.edges[0].kind, 'view-connection');
    const compact = compileText(`class Clerk\n  ${shape} Statement {}`);
    assert.deepEqual(compact.diagnostics[0].location, { line: 2, column: brace });
  });
}

test('standalone Node and reused Sequence source words keep their ordinary readers', () => {
  const deployment = compileText('node Host {\nartifact Config\n}');
  assert.ok(deployment.ok);
  assert.equal(deployment.input.nodes[0].descriptionShape, undefined);
  assert.equal(deployment.input.nodes[0].kind, 'device');
  for (const name of ['Action', 'Hexagon', 'Process']) {
    const sequence = compileText(`participant ${name}\n${name} -> 17`);
    assert.ok(sequence.ok);
    assert.equal(sequence.input.type, 'sequence');
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} renders polygonal source with retained end captions`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-description-node-faces="true"/);
    assert.match(svg, /file the verified record/);
  });
}
