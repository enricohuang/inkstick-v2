import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/curved-description-source.ink', import.meta.url), 'utf8');

test('Cloud and Queue source compile to independent display and semantic identities', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Network', 'group', undefined, 'cloud'], ['Receipt', 'group', 'Network', 'file'],
    ['Outbox', 'group', undefined, 'queue'], ['Batch', 'artifact', undefined, 'artifact'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.2.descriptionShape'], { line: 5, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.2.label'], { line: 5, column: 7 });
  assert.deepEqual(result.input.edges.map(({ kind, navigation }) => [kind, navigation]),
    [['view-connection', 'target'], ['view-connection', 'target']]);
  const xmi = exportXmi(result.input);
  assert.match(xmi.xml, /xmi:type="uml:Artifact"/);
  assert.equal(xmi.relationshipCount, 0);
});

test('Queue remains a Sequence participant in a plain conversation', () => {
  const result = compileText('queue "Review outbox" as Outbox\nparticipant Dispatch\nOutbox --> Dispatch');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.participants.map(({ id, kind }) => [id, kind]),
    [['Outbox', 'queue'], ['Dispatch', 'participant']]);
});

test('Queue braces and neighboring declarations select the appropriate structural form', () => {
  const scope = compileText('queue Outbox {\n}');
  assert.ok(scope.ok);
  assert.equal(scope.input.type, 'class');
  assert.equal(scope.input.nodes[0].descriptionShape, 'queue');
  assert.equal(scope.input.nodes[0].container, true);
  const typed = compileText('component Console\nqueue Outbox\nConsole --> Outbox');
  assert.ok(typed.ok);
  assert.equal(typed.input.type, 'deployment');
  assert.deepEqual(typed.input.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]),
    [['component', 'component'], ['group', 'queue']]);
  const state = compileText('diagram state\nqueue Outbox {\n}');
  assert.ok(state.ok);
  assert.equal(state.input.nodes[0].descriptionShape, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws curved source, its children and the Queue cap`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-description-shape="cloud"/);
    assert.match(svg, /data-description-queue-cap="true"/);
    assert.match(svg, /Approved receipt/);
  });
}
