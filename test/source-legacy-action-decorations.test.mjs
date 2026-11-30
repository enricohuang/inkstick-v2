import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-action-decorations.ink', import.meta.url), 'utf8');

test('classic action decorations preserve semantic IDs and hide authored stereotypes in both styles', async () => {
  const model = parseText(sample);
  const actions = model.nodes.filter(node => node.kind === 'action');
  assert.deepEqual(actions.map(({ id, label, stereotype, style }) => [id, label, stereotype, style.background]), [
    ['seal', 'Check the seal', 'inspection', '#add8e6'],
    ['receipt', 'File the receipt', 'record', '#ffffe0'],
  ]);
  assert.deepEqual(model.viewRules.map(({ action, area, selector }) => [action, area, selector.value]),
    [['hide', 'stereotype', 'seal'], ['hide', 'stereotype', 'receipt']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /Check the seal/);
    assert.doesNotMatch(svg, />«(?:inspection|record)»</);
  }
});

test('redeclaring a decorated action uses its first caption and owner and the last explicit properties', () => {
  const source = 'partition Intake {\n(*) --> "First\\lCaption" as item <<draft>> #Blue\n}\npartition Archive {\n"Updated" as item <<approved>> #Pink --> (*)\n}';
  const model = parseText(source);
  const item = model.nodes.find(node => node.id === 'item');
  assert.equal(item.label, 'First\nCaption');
  assert.equal(item.parent, model.nodes.find(node => node.label === 'Intake').id);
  assert.equal(item.stereotype, 'approved');
  assert.equal(item.style.background, '#ffc0cb');
  assert.equal(item.headerTextStyle.alignment, 'left');
  assert.equal(model.viewRules.length, 1);
});

test('bare angle prose lowers separately from identity and aliases precede modifiers', () => {
  const model = parseText('(*) --> Check <<signed>> receipt: ready?\n"Check <<signed>> receipt: ready?" --> (*)');
  const item = model.nodes.find(node => node.kind === 'action');
  assert.equal(item.label, 'Check «signed» receipt: ready?');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [[model.nodes[0].id, item.id], [item.id, model.nodes[2].id]]);
  const failure = compileText('(*) --> "Review" <<signed>> as review');
  assert.equal(failure.ok, false);
  assert.deepEqual(failure.diagnostics.map(d => [d.code, d.location.column]), [['text-syntax', 31]]);
});
