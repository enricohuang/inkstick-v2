import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

test('the final global linetype selects shaft geometry and preserves connector semantics', async () => {
  const source = await readFile(new URL('../examples/source-line-routing.ink', import.meta.url), 'utf8');
  const polyline = parseText(source);
  const replaced = source.replace('linetype polyline', 'linetype wrong\nskinparam {\n  LineType OrThO\n}');
  const rightAngle = compileText(replaced);
  assert.equal(polyline.layoutOptions.edgeRouting, 'polyline');
  assert.equal(rightAngle.input.layoutOptions.edgeRouting, 'orthogonal');
  assert.deepEqual(rightAngle.sourceMap['layoutOptions.edgeRouting'], { line: 4, column: 12 });
  assert.deepEqual(rightAngle.diagnostics, []);
  assert.deepEqual(rightAngle.input.edges, polyline.edges);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const straight = await render(polyline, { renderer });
    const square = await render(rightAngle.input, { renderer });
    assert.deepEqual(straight.layout.nodes, square.layout.nodes);
    assert.equal(straight.svg === square.svg, false);
  }
});

test('only supported linetype contexts assign the graph field with physical provenance', async () => {
  const include = createMemoryIncludeResolver({ 'route.iuml': '\n  skinparam linetype "ortho"' });
  const source = '!include route.iuml\nclass Fork\nclass Lane\nFork --> Lane';
  const compiled = await compileTextAsync(source, { include });
  const at = compiled.sourceMap['layoutOptions.edgeRouting'];
  assert.equal(compiled.input.layoutOptions.edgeRouting, 'spline');
  assert.deepEqual([at.file, at.line, at.column], ['route.iuml', 2, 22]);
  assert.equal(compiled.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(compiled.diagnostics[0].location, at);
  const inactive = compileText('skinparam linetype ortho\nskinparam linetype polyline\nstart\n:Pack order;\nstop');
  assert.equal(inactive.input.layoutOptions?.edgeRouting, undefined);
  assert.deepEqual(inactive.diagnostics.map(d => [d.code, d.location.line]), [
    ['text-style-noop', 1], ['text-style-noop', 2],
  ]);
  const ignored = compileText('skinparam classLineType polyline\nskinparam linetype<<Cold>> ortho\nclass Sensor');
  assert.equal(ignored.input.layoutOptions?.edgeRouting, undefined);
  assert.deepEqual(ignored.diagnostics.map(d => [d.code, d.location.column]), [
    ['text-style-noop', 1], ['text-style-noop', 1],
  ]);
  const literal = parseText('class Sensor\nnote right of Sensor\nskinparam linetype polyline\nend note');
  assert.equal(literal.nodes[1].label, 'skinparam linetype polyline');
  assert.equal(literal.layoutOptions?.edgeRouting, undefined);
});
