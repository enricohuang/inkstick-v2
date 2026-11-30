import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-legacy-branches.ink', import.meta.url), 'utf8');

test('classic branches connect both alternatives to an authored shared endpoint', async () => {
  const model = parseText(source);
  assert.deepEqual(model.nodes.map(({ id, kind, label }) => [id, kind, label]), [
    ['_legacy_1', 'initial', ''], ['approved', 'decision', 'Release approved?'],
    ['_legacy_2', 'action', 'Authorize the shipment'], ['record', 'action', 'Record the decision'],
    ['_legacy_3', 'action', 'Request more evidence'], ['_legacy_4', 'final', ''],
  ]);
  assert.deepEqual(model.edges.map(({ from, to, label }) => [from, to, label]), [
    ['_legacy_1', 'approved', undefined], ['approved', '_legacy_2', 'yes'], ['_legacy_2', 'record', undefined],
    ['approved', '_legacy_3', 'no'], ['_legacy_3', 'record', undefined], ['record', '_legacy_4', undefined],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(source, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /Release approved\?/);
  }
});

test('closing nested classic branches retains the last endpoint and repeated captions have distinct identities', () => {
  const model = parseText('(*) --> if ready then\n--> Scan\nelse\nif ready then\n--> Review\nelse\n--> Wait\nend if\nendif\n--> (*)');
  const [outer, inner] = model.nodes.filter(node => node.kind === 'decision');
  assert.equal(outer.label, inner.label);
  assert.notEqual(outer.id, inner.id);
  assert.ok(model.edges.some(edge => edge.from === outer.id && edge.to === inner.id));
  assert.deepEqual(model.edges.at(-1)?.from, model.nodes.find(node => node.label === 'Wait').id);
  assert.ok(model.nodes.every(node => node.kind !== 'merge'));
});

test('bare branch prose, literal names and then inside a quoted caption have distinct roles', () => {
  const model = parseText('(*) --> if "Plan then confirm?" as 复核 then\n--> if ready as new check\n--> Review\nend if\nendif\n复核 --> (*)');
  assert.deepEqual(model.nodes.filter(node => node.kind === 'decision').map(({ label, qualifiedName }) => [label, qualifiedName]),
    [['Plan then confirm?', ['复核']], ['ready as new check', undefined]]);
  assert.equal(model.edges.at(-1).from, model.nodes[1].id);
});

test('unfinished and unmatched branches are located without intercepting compact Activity if', () => {
  const open = compileText('(*) --> if "ready" then\n--> B');
  assert.equal(open.ok, true);
  assert.deepEqual(open.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['legacy-open-branch', 1, 9]]);
  assert.equal(compileText('(*) --> A\n  endif').diagnostics[0].location.column, 3);
  assert.equal(parseText('if (Ready?) then\n:Review;\nendif').nodes.at(-1).kind, 'merge');
  assert.equal(parseText('Alice -> Bob: if "ready" then').type, 'sequence');
  const compact = compileText('if ready then\n:Record;\nendif');
  assert.equal(compact.ok, false);
  assert.deepEqual(compact.diagnostics[0].expected, ['(']);
  assert.deepEqual(compact.diagnostics[0].location, { line: 1, column: 4 });
});
