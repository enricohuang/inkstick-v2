import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-compact-circle-paints.ink', import.meta.url), 'utf8');

test('State circles retain their measured nodes, fill and independent stroke patterns', async () => {
  const model = parseText(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    const initial = layout.nodes.find(row => row.node.kind === 'initial');
    const final = layout.nodes.find(row => row.node.kind === 'final');
    assert.equal(initial.node.style.background, 'lightblue');
    assert.equal(initial.node.style.color, '#2e8b57');
    assert.deepEqual(initial.node.style.dash, [4, 2]);
    assert.equal(final.node.style.dash, undefined);
    assert.equal(final.node.style.line, 'solid');
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('the compact end and stop styles select separate graph kinds', async () => {
  const source = '<style>\nactivityDiagram { end { LineColor SeaGreen; } stop { LineColor Red; } }\n</style>\n'
    + 'start\nif (Urgent) then\n:Escalate;\nend\nelse\n:Review;\nstop\nendif';
  const { layout } = await render(source);
  assert.equal(layout.nodes.find(row => row.node.kind === 'flow-final').node.style.color, '#2e8b57');
  assert.equal(layout.nodes.find(row => row.node.kind === 'final').node.style.color, '#ff0000');
  const classic = compileText('<style>\nactivityDiagram { end { LineColor SeaGreen; } }\n</style>\n(*) --> Review\n--> (*)');
  assert.equal(classic.sourceActivityDialect, 'legacy');
  assert.ok(classic.input.styleRules.every(rule => rule.selector.kind === 'final'));
});

test('inactive and invalid compact role declarations report the authored property', () => {
  const state = '\nstate Review\n[*] --> Review\nReview --> [*]';
  const inactive = compileText('<style>\nstateDiagram { circle { Padding 10; } }\n</style>' + state);
  assert.ok(inactive.ok);
  assert.deepEqual(inactive.diagnostics.map(d => [d.code, d.location.line, d.location.column]),
    [['text-style-unsupported', 2, 24]]);
  const invalid = compileText('<style>\nstateDiagram { start { LineColor NoNamedColor; } }\n</style>' + state);
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 2, 23]]);
});
