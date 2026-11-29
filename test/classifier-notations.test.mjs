import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  classifierNotationDefinitions, classifierNotations, classifierViewNotation,
  diagram, exportXmi, render, rendererNames, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/classifier-notations.json', import.meta.url), 'utf8'));

test('classifier builders use the canonical owner for each notation', () => {
  const builder = diagram('class');
  for (const notation of classifierNotations) builder.classifier(notation, notation);
  const { nodes } = builder.build();
  assert.deepEqual(nodes.map(classifierViewNotation), classifierNotations);
  assert.deepEqual(nodes.map(node => node.kind), classifierNotations.map(notation => classifierNotationDefinitions[notation].kind));
  assert.equal(classifierViewNotation({ kind: 'interface', classifierSymbol: 'circle' }), 'circle');
});

test('a boxed notation requires its semantic owner and a box', () => {
  for (const node of [
    { id: 'Draft', kind: 'interface', classifierNotation: 'record' },
    { id: 'Reader', kind: 'interface', classifierNotation: 'protocol', interfaceNotation: 'circle' },
  ]) {
    const result = validateModel({ type: 'class', nodes: [node] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(diagnostic =>
      diagnostic.code === 'classifier-notation-owner' && diagnostic.path === 'nodes.0.classifierNotation'));
  }
  const { xml } = exportXmi(example);
  assert.match(xml, /<UML:Class\b[^>]+name="Signed receipt"/);
  assert.match(xml, /<UML:Class\b[^>]+name="Receipt reviewer"[^>]+isInterface="true"/);
});

for (const renderer of rendererNames) {
  test(`${renderer} uses derived spots and a measured authored override`, async () => {
    const { svg, layout } = await render(example, { renderer, metadata: false });
    assert.ok(svg.includes('data-classifier-spot="receipt" data-spot-label="E"'));
    assert.ok(svg.includes('data-classifier-spot="reviewer" data-spot-label="P"'));
    assert.ok(svg.includes('data-classifier-spot="approval" data-spot-label="V"'));
    assert.ok(svg.includes('#d7e4bb'));
    assert.deepEqual(layout.nodes[1].header.map(row => row.text), ['Receipt reviewer']);
    assert.ok((await render(example, { renderer, metadata: false })).svg === svg);
  });
}
