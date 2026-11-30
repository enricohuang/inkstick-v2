import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-configured-namespace-separators.ink', import.meta.url), 'utf8');

test('configured doubled colons share declaration, scope and endpoint parsing', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const left = names.find(['Harbor', 'Intake', 'Manifest'])[0];
  const right = names.find(['Harbor', 'Dispatch'])[0];
  const [edge] = result.input.edges;
  assert.deepEqual([edge.from, edge.to, edge.kind], [left.id, right.id, 'directed-association']);
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 8, column: 30 });
});

test('a configured glyph leaves literal dots within a segment and admits Unicode classifier paths', () => {
  const input = 'set separator →\nclass Harbor.West→Manifest\nclass Harbor.West→Gate\nHarbor.West→Manifest ..> Harbor.West→Gate';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const owner = names.find(['Harbor.West'])[0];
  assert.equal(owner.label, 'Harbor.West');
  assert.equal(names.find(['Harbor.West', 'Manifest'])[0].parent, owner.id);
  assert.deepEqual(result.input.edges.map(({ from, to }) => [from, to]), [['Manifest', 'Gate']]);
});

test('doubled-colon names report a located conflict on map and classifier row endpoints', () => {
  for (const owner of ['map Rules {\n  key => Value\n}', 'class Rules {\n  +key: String\n}']) {
    const input = 'set separator ::\n' + owner + '\nclass Ticket\nTicket --> Rules::key';
    const result = compileText(input);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line: 6, column: 12 });
    assert.match(result.diagnostics[0].message, /map row endpoints conflict/);
  }
});

for (const renderer of rendererNames) {
  test(renderer + ' keeps the package paths and edge direction with the configured separator', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.ok(svg.includes('Manifest') && svg.includes('Dispatch'));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Manifest', 'Dispatch']]);
  });
}
