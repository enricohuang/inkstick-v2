import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-workflow-bar-paints.ink', import.meta.url), 'utf8');

test('classic bar paint preserves its fork and join topology in both renderers', async () => {
  const model = parseText(sample);
  const bars = model.nodes.filter(node => node.kind === 'synchronization');
  assert.equal(bars.length, 2);
  assert.equal(model.edges.filter(edge => edge.from === bars[0].id).length, 2);
  assert.equal(model.edges.filter(edge => edge.to === bars[1].id).length, 2);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    const painted = layout.nodes.filter(row => row.node.kind === 'synchronization');
    assert.ok(painted.every(row => row.node.style.width === 0 && row.node.style.background === 'lightblue'));
    const groups = [...svg.matchAll(/data-workflow-shape="synchronization"[^>]*>([\s\S]*?)<\/g>/g)];
    assert.equal(groups.length, 2);
    assert.ok(groups.every(group => /fill="(?:lightblue|#add8e6)"/i.test(group[1])));
  }
});

test('compact Activity adds an independent outline and State keeps its own bar selectors', async () => {
  const compact = 'skinparam activity {\n BarColor #red-#blue\n}\nstart\nfork\n:Read;\nfork again\n:Verify;\nend fork\nstop';
  const view = await render(compact);
  const fork = view.layout.nodes.find(row => row.node.kind === 'fork');
  assert.equal(fork.node.style.width, 1);
  assert.deepEqual(fork.node.style.background, fork.node.style.strokeGradient);
  const state = parseText('skinparam ActivityBarColor Cyan\nstate Gate <<fork>>\nstate Review\n[*] --> Gate\nGate --> Review');
  const rule = state.styleRules.find(({ selector }) => selector.diagram === 'state' && selector.kind === 'fork');
  assert.equal(rule.style.width, 0);
  assert.equal(rule.style.background, 'cyan');
});

test('invalid bar paint and qualified native no-ops have stable source locations', () => {
  const bad = compileText('  skinparam ActivityBarColor Unknown\n(*) --> ===gate===');
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 1, 3]]);
  const qualified = compileText('skinparam activity<<case>> {\n  BarColor Red\n}\n(*) --> ===gate===');
  assert.equal(qualified.ok, true);
  assert.equal(qualified.input.styleRules, undefined);
  assert.deepEqual(qualified.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-style-noop', 2, 3]]);
});
