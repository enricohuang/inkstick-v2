import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render, rendererNames, textCapabilities } from '@inkstick/core';

const source = await readFile(new URL('../examples/cross-container-direction.ink', import.meta.url), 'utf8');
const directive = '!pragma horizontalLineBetweenDifferentPackageAllowed';

test('the legacy cross-container switch retains the explicit link and measured output', async () => {
  const baseline = parseText(source.replace(directive, ''));
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(parseText(source), baseline);
  assert.equal(baseline.edges[0].layout.direction, 'right');
  assert.equal(baseline.nodes.find(node => node.id === 'Review').parent, 'Dispatch');
  assert.equal(result.diagnostics[0].code, 'text-pragma-noop');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 1 });
  assert.match(textCapabilities.crossContainerCompatibility.source, /horizontalLineBetweenDifferentPackageAllowed/);
  for (const renderer of rendererNames) {
    const [ordinary, legacy] = await Promise.all([render(baseline, { renderer }), render(source, { renderer })]);
    assert.equal(ordinary.svg, legacy.svg);
  }
});

test('source mapping distinguishes included directives from display text', () => {
  const include = createMemoryIncludeResolver({ '/settings.ink': directive });
  const included = compileText(source.replace(directive, '!include settings.ink'), { sourceName: '/main.ink', include });
  assert.ok(included.ok, JSON.stringify(included.diagnostics));
  assert.equal(included.diagnostics[0].location.file, '/settings.ink');
  const literal = compileText(`class Parcel\nnote right of Parcel\n${directive}\nend note`);
  assert.ok(literal.ok, JSON.stringify(literal.diagnostics));
  assert.equal(literal.input.nodes.find(node => node.kind === 'note').label, directive);
  assert.ok(!literal.diagnostics.some(diagnostic => diagnostic.code === 'text-pragma-noop'));
});
