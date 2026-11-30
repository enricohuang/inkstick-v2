import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-description-stereotypes.ink', import.meta.url), 'utf8');

test('stereotyped Deployment elements keep model roles, alias references and physical qualifier origins', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, descriptionShape, stereotype }) =>
    [id, kind, descriptionShape, stereotype]), [
    ['Station', 'device', 'node', undefined],
    ['Clerk', 'actor', 'actor', 'intake'],
    ['Desk', 'group', 'boundary', 'counter'],
    ['Review', 'group', 'control', 'policy'],
    ['_text_element_1', 'group', 'queue', 'buffer'],
  ]);
  assert.equal(result.input.edges.at(-1).to, '_text_element_1');
  assert.deepEqual(result.input.nodes.at(-1).qualifiedName, ['Pending returns']);
  assert.deepEqual(result.sourceMap['nodes.1.stereotype'], { line: 4, column: 34 });
  assert.deepEqual(result.sourceMap['nodes.3.stereotype'], { line: 6, column: 38 });
});

test('stereotyped Boundary and Entity declarations still select Sequence and Class in their own contexts', () => {
  const sequence = compileText('boundary Intake <<counter>>\nentity Receipt <<document>>\nIntake -> Receipt');
  assert.ok(sequence.ok, JSON.stringify(sequence.diagnostics));
  assert.equal(sequence.input.type, 'sequence');
  assert.deepEqual(sequence.input.participants.map(({ kind, stereotypes }) =>
    [kind, stereotypes]), [['boundary', ['counter']], ['entity', ['document']]]);
  const graph = compileText('entity Receipt <<document>> {\n  reference: String\n}');
  assert.ok(graph.ok, JSON.stringify(graph.diagnostics));
  assert.equal(graph.input.type, 'class');
  assert.equal(graph.input.nodes[0].classifierNotation, 'entity');
  assert.equal(graph.input.nodes[0].stereotype, 'document');
});

for (const renderer of rendererNames) {
  test(renderer + ' draws external stereotype and diagram captions', async () => {
    const { svg } = await render(source, { renderer });
    const texts = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'))
      .map(element => element.textContent);
    for (const text of ['Returns clerk', 'Intake desk', 'Review request', 'Pending returns', '«intake»', '«policy»'])
      assert.ok(texts.includes(text), text);
  });
}
