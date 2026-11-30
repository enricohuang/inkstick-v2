import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-legacy-synchronization.ink', import.meta.url), 'utf8');

test('classic named bars retain both branches and an invisible source code', async () => {
  const model = parseText(source);
  const bars = model.nodes.filter(node => node.kind === 'synchronization');
  assert.deepEqual(bars.map(node => [node.id, node.label]), [['_legacy_2', ''], ['_legacy_4', '']]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    ['_legacy_1', '_legacy_2'], ['_legacy_2', '_legacy_3'], ['_legacy_3', '_legacy_4'],
    ['_legacy_2', '_legacy_5'], ['_legacy_5', '_legacy_4'], ['_legacy_4', '_legacy_6'], ['_legacy_6', '_legacy_7'],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(source, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.equal(layout.nodes.filter(row => row.node.kind === 'synchronization').length, 2);
    assert.ok(layout.nodes.find(row => row.node.id === '_legacy_2').width > 100);
    assert.ok(!svg.includes('>launch<') && !svg.includes('>ready<'));
  }
});

test('marker-free bars and Unicode or dotted codes reuse their own identity', () => {
  const model = parseText('==审核.阶段== --> "审核.阶段"\n--> ===记录===\n===审核.阶段=== --> Confirm\n--> ===记录===');
  assert.equal(model.type, 'activity');
  assert.deepEqual(model.nodes.map(node => [node.kind, node.label]), [
    ['synchronization', ''], ['action', '审核.阶段'], ['synchronization', ''], ['action', 'Confirm'],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    ['_legacy_1', '_legacy_2'], ['_legacy_2', '_legacy_3'], ['_legacy_1', '_legacy_4'], ['_legacy_4', '_legacy_3'],
  ]);
  assert.equal(parseText('Alice -> Bob: archive ===ready===').type, 'sequence');
});

test('legacy UML edition validation applies to a recognized bar and invalid codes stay located', () => {
  assert.equal(parseText('uml 1.5\n' + source).umlVersion, '1.5');
  const code = compileText('(*) --> ===two words===\n--> (*)');
  assert.equal(code.ok, false);
  assert.deepEqual([code.diagnostics[0].code, code.diagnostics[0].location.column], ['text-syntax', 9]);
});
