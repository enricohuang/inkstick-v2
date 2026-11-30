import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-compact-bar-css.ink', import.meta.url), 'utf8');

test('State fork and join consume separate CSS fills in both local renderers', async () => {
  const model = parseText(sample);
  assert.deepEqual(model.styleRules.map(({ selector, style }) => [selector.diagram, selector.kind, style.background, style.width]),
    [['state', 'fork', 'lightblue', 0], ['state', 'join', 'palegreen', 0]]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    const fork = layout.nodes.find(row => row.node.kind === 'fork');
    const join = layout.nodes.find(row => row.node.kind === 'join');
    assert.equal(fork.node.style.background, 'lightblue');
    assert.equal(join.node.style.background, 'palegreen');
    assert.equal(fork.node.style.width, 0);
    assert.equal(join.node.style.width, 0);
    assert.equal(model.edges.filter(edge => edge.from === fork.node.id).length, 2);
    assert.equal(model.edges.filter(edge => edge.to === join.node.id).length, 2);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('Activity CSS bar styles use the factory outline policy and respect source order', () => {
  const css = '<style>\nactivityBar { BackgroundColor Cyan; }\nactivityDiagram { activityBar { BackgroundColor #red-#blue; } }\n</style>\n';
  const modern = parseText(css + 'start\nfork\n:Read;\nfork again\n:Verify;\nend fork\nstop');
  const classic = parseText(css + '(*) --> ===gate===\n--> Read\n--> (*)');
  const selected = model => model.styleRules.filter(rule => rule.selector.diagram === 'activity' && rule.selector.kind === 'fork');
  assert.deepEqual(selected(modern).map(rule => rule.style.width), [1, 1]);
  assert.deepEqual(selected(classic).map(rule => rule.style.width), [0, 0]);
  const pen = selected(modern).at(-1).style;
  assert.equal(pen.background.direction, 'vertical');
  assert.deepEqual(pen.background, pen.strokeGradient);
});

test('inactive CSS bar strokes and malformed paint keep the physical declaration location', () => {
  const state = '\nstate Gate <<fork>>\nstate Review\n[*] --> Gate\nGate --> Review';
  const inactive = compileText('<style>\nstateDiagram { fork { LineColor Pink; } }\n</style>' + state);
  assert.equal(inactive.ok, true);
  assert.equal(inactive.input.styleRules, undefined);
  assert.deepEqual(inactive.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-style-noop', 2, 22]]);
  const bad = compileText('<style>\nstateDiagram { fork { BackgroundColor NoNamedColor; } }\n</style>' + state);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 2, 22]]);
});
