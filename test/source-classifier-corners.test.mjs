import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-classifier-corners.ink', import.meta.url), 'utf8');
const css = (rules, diagram = 'class Receipt') => `<style>\n${rules}\n</style>\n${diagram}`;

test('Class RoundCorner converts diameter and resolves a stereotype reset', async () => {
  const model = parseText(example);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(example, { renderer, metadata: true });
    assert.deepEqual(layout.nodes.map(({ node }) => node.style.cornerRadius), [18, 0]);
    assert.ok(layout.nodes[0].cornerInset > 0);
    assert.equal(layout.nodes[1].cornerInset, undefined);
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Receipt', 'Archive']]);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('Object corner distance normalizes units and signs while preserving the physical origin', () => {
  const source = css('objectDiagram { object { RoundCorner -20px; } }', 'object Inbox');
  const compiled = compileText(source);
  assert.ok(compiled.ok);
  assert.equal(compiled.input.styleRules[0].style.cornerRadius, 10);
  assert.deepEqual(compiled.input.styleRules[0].selector, {
    target: 'node', kind: 'object', diagram: 'object', notation: 'classifier-box', cascade: 'source-order',
  });
  assert.deepEqual(compiled.sourceMap['styleRules.0.style.cornerRadius'], { line: 2, column: 25 });
  assert.equal(compiled.diagnostics[0].code, 'text-style-noop');
});

test('malformed decimals fail while unsupported corner roles remain located no-ops', () => {
  const broken = compileText(css('class { RoundCorner 1.2.3; }'));
  assert.equal(broken.ok, false);
  assert.equal(broken.diagnostics[0].code, 'text-syntax');
  assert.equal(broken.diagnostics[0].location.column, 8);
  assert.match(broken.diagnostics[0].hint, /diameter/);
  const inactive = compileText(css('class { DiagonalCorner 8; header { RoundCorner 16; } }'));
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules, undefined);
  assert.deepEqual(inactive.diagnostics.map(d => d.code), ['text-style-noop', 'text-style-noop']);
});
