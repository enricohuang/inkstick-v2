import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-compact-symbol-shadows.ink', import.meta.url), 'utf8');
const state = 'state Review\n[*] --> Review\nReview --> [*]';
const sheet = (rules, body = state) => `<style>\n${rules}\n</style>\n${body}`;

test('compact CSS selects distinct silhouette distances in both SVG renderers', async () => {
  const model = parseText(example);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(example, { renderer, metadata: true });
    const distances = Object.fromEntries(layout.nodes.map(({ node }) => [node.kind, node.style?.shadow]));
    assert.equal(distances.initial, 0);
    assert.equal(distances.final, 5.5);
    assert.equal(distances.history, 8);
    assert.equal(distances.fork, 4);
    assert.equal(distances.state, undefined);
    assert.equal([...svg.matchAll(/data-shadow="true"/g)].length, 3);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('only active winning malformed shadow distances reject a source', () => {
  const invalid = 'start { Shadowing invalid; }';
  const rejected = compileText(sheet(invalid));
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 2, 8]]);
  assert.match(rejected.diagnostics[0].hint, /decimal distance/);

  const overridden = compileText(sheet(invalid + '\nstart { Shadowing 3; }'));
  assert.ok(overridden.ok);
  assert.equal(overridden.diagnostics[0].code, 'text-style-noop');
  assert.match(overridden.diagnostics[0].message, /overridden/);
  const inactive = compileText(sheet('history { Shadowing invalid; }'));
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules[0].style.shadow, 0);
  assert.equal(inactive.diagnostics[0].code, 'text-style-noop');
});

test('normalized distances and invalid include values point to the authored CSS property', () => {
  const normalized = compileText(sheet('circle { Shadowing -4px; }\nstart { Shadowing 1e2; }'));
  assert.ok(normalized.ok);
  assert.deepEqual([...new Set(normalized.input.styleRules.map(rule => rule.style.shadow))], [4, 12]);
  assert.deepEqual(normalized.diagnostics.map(d => [d.code, d.location.line, d.location.column]),
    [['text-style-noop', 2, 9], ['text-style-noop', 3, 8]]);

  const included = compileText('!include distance.ink\n' + state, {
    sourceName: 'handoff.ink', include: () => ({ id: 'distance.ink', source: sheet('start { Shadowing true; }', '') }),
  });
  assert.equal(included.ok, false);
  const issue = included.diagnostics[0];
  assert.equal(issue.code, 'text-syntax');
  assert.equal(issue.location.file, 'distance.ink');
  assert.equal(issue.location.line, 2);
  assert.equal(issue.location.column, 8);
  assert.deepEqual(issue.expansionTrace, [{ file: 'handoff.ink', line: 1, column: 1 }]);
});
