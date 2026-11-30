import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-workflow-terminal-paints.ink', import.meta.url), 'utf8');

test('Activity terminal source rules separate initial fill and final ring paint in both renderers', async () => {
  const model = parseText(sample);
  assert.deepEqual(model.styleRules.map(rule => [rule.selector.kind, rule.style]),
    [['initial', { background: '#add8e6' }], ['final', { color: '#2e8b57' }]]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    const initial = layout.nodes.find(row => row.node.kind === 'initial');
    const final = layout.nodes.find(row => row.node.kind === 'final');
    assert.equal(initial.node.style.background, '#add8e6');
    assert.equal(final.node.style.color, '#2e8b57');
    assert.equal(final.node.style.background, undefined);
    const initialShape = svg.match(/data-workflow-shape="initial"[^>]*>([\s\S]*?)<\/g>/)[1];
    const finalShape = svg.match(/data-workflow-shape="final"[^>]*>([\s\S]*?)<\/g>/)[1];
    assert.match(initialShape, /fill="#add8e6"/i);
    assert.match(finalShape, /stroke="#2e8b57"/i);
    assert.doesNotMatch(finalShape, /fill="#2e8b57"/i);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('the final declared scalar pen clears a source gradient', async () => {
  const compact = 'skinparam activity {\n EndColor #red-blue\n}\nstart\n:Compare;\nstop';
  const model = parseText(compact + '\nskinparam ActivityEndColor SeaGreen');
  assert.equal(model.styleRules[0].style.strokeGradient.direction, 'vertical');
  assert.equal(model.styleRules[1].style.color, '#2e8b57');
  const { layout } = await render(model);
  const final = layout.nodes.find(row => row.node.kind === 'final');
  assert.equal(final.node.style.color, '#2e8b57');
  assert.equal(final.node.style.strokeGradient, undefined);
});

test('terminal paint validates only in the Activity factory and retains other rule origins', () => {
  const malformed = compileText('skinparam ActivityStartColor Unknown\n(*) --> Check');
  assert.equal(malformed.ok, false);
  assert.deepEqual(malformed.diagnostics.map(d => [d.code, d.location.column]), [['text-syntax', 30]]);
  const inactive = compileText('skinparam ActivityStartColor Unknown\n<style>\nroot { BackgroundColor LightBlue; }\n</style>\nclass Receipt');
  assert.equal(inactive.ok, true);
  assert.equal(inactive.input.styleRules[0].selector.target, 'page');
  assert.equal(inactive.sourceMap['styleRules.0'].line, 3);
  assert.deepEqual(inactive.diagnostics.map(d => [d.code, d.location.line]), [['text-style-noop', 1]]);
});
