import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-classifier-shadows.ink', import.meta.url), 'utf8');
const css = (styles, body) => `<style>\n${styles}\n</style>\n${body}`;

test('boxed Class roles and stereotype overrides pass through the shared shadow renderer', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(source, { renderer, metadata: true });
    const values = Object.fromEntries(layout.nodes.map(({ node }) => [node.id, node.style?.shadow]));
    assert.deepEqual(values, { Receipt: 6, Archive: 0 });
    assert.equal([...svg.matchAll(/data-shadow="true"/g)].length, 1);
    assert.deepEqual(extractDiagramMetadata(svg).model, parseText(source));
  }
});

test('Object boxes keep their own family scope and role', async () => {
  const authored = css('class { Shadowing 5; }\nobjectDiagram { object { Shadowing 8; } }',
    'object Box\nobject Shelf\nBox -- Shelf');
  const { layout } = await render(authored);
  assert.deepEqual(layout.nodes.map(({ node }) => [node.kind, node.style.shadow]), [['object', 8], ['object', 8]]);
});

test('a header or inactive invalid value does not shadow its classifier', () => {
  const header = compileText(css('class { header { Shadowing 8; } }', 'class Receipt'));
  assert.ok(header.ok);
  assert.equal(header.input.styleRules, undefined);
  assert.equal(header.diagnostics[0].code, 'text-style-noop');
  const inactive = compileText(css('object { Shadowing false; }', 'class Receipt'));
  assert.ok(inactive.ok);
  assert.equal(inactive.input.styleRules[0].style.shadow, 0);
  assert.equal(inactive.diagnostics[0].code, 'text-style-noop');
  const active = compileText(css('class { Shadowing 1.2.3; }', 'class Receipt'));
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 2, 8]]);
});
