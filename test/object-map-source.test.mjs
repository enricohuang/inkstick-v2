import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/object-map-source.ink', import.meta.url), 'utf8');

test('native Map rows retain literal columns and update an earlier key in place', () => {
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.type, 'object');
  assert.deepEqual(result.input.nodes[0].mapEntries, [
    { key: 'dock 4', value: 'Ready at 14:00' },
    { key: 'dock 7', value: '' },
    { key: 'night', value: 'Gate opens\nAfter 18:00' },
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.mapEntries.0.key'], { line: 8, column: 3 });
  const continued = result.sourceMap['nodes.0.mapEntries.2.value.$display.1'];
  assert.equal(continued.line, 7);
  assert.equal(continued.displayOrigins[0].location.column, continued.column);
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['text-notation-noop']);
  assert.deepEqual(result.input.viewRules[0].excludeNotations, ['object-map']);
});

test('Map declaration syntax accepts an empty panel and locates an invalid body row', () => {
  assert.deepEqual(parseText('map Empty').nodes[0].mapEntries, []);
  const invalid = compileText('map Registry {\n  invalid row\n}');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics[0].location, { line: 2, column: 3 });
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders Map source and canonical JSON identically`, async () => {
    const options = { renderer, metadata: false };
    const fromSource = await render(source, options);
    assert.equal(fromSource.svg, (await render(parseText(source), options)).svg);
    assert.match(fromSource.svg, /Ready at 14:00/);
    assert.match(fromSource.svg, /data-map-key="dock 7"/);
    assert.doesNotMatch(fromSource.svg, /Ready by noon/);
    const removed = await render(source.replace('hide Registry', 'remove Registry'), options);
    assert.equal(removed.layout.nodes.some(node => node.node.id === 'Registry'), false);
  });
}
