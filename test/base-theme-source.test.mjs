import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/base-theme-source.ink', import.meta.url), 'utf8');

test('compact theme selects the same canonical value for every reader', () => {
  for (const [body, type, column] of [
    ['class Desk', 'class', 7],
    ['object Desk', 'object', 7],
    ['state Ready', 'state', 7],
    ['Operator -> Desk: inspect', 'sequence', 7],
    ['robust Scan\n@0\nScan is Ready', 'timing', 1],
    ['start\n:Inspect;\nstop', 'activity', 1],
  ]) {
    const result = compileText('theme clean\n' + body);
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    assert.equal(result.input.type, type);
    assert.equal(result.input.theme, 'clean');
    assert.deepEqual(result.sourceMap.theme, { line: 1, column });
  }
});

test('the compact theme reports a duplicate at the physical configuration line', () => {
  const result = compileText('@startuml\nclass Desk\n@enduml', {
    configurations: [{ id: 'first.ink', source: 'theme paper' }, { id: 'second.ink', source: '\n  theme blueprint' }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Duplicate theme declaration.');
  assert.deepEqual(result.diagnostics[0].location, { file: 'second.ink', line: 2, column: 9 });
});

test('canonical validation locates an invalid theme at its authored value', () => {
  const invalid = '@startuml\n  theme unavailable\nclass Desk\n@enduml';
  const result = compileText(invalid);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.theme, 'unavailable');
  assert.throws(() => parseText(invalid), error => {
    assert.deepEqual(error.diagnostics.map(({ code, path, location }) => [code, path, location]),
      [['schema', 'theme', { line: 2, column: 9 }]]);
    return true;
  });
});

test('theme is usable as an endpoint alias and as literal classifier body text', () => {
  const diagram = parseText('class theme {\n  theme pastel\n}\nclass Desk\ntheme --> Desk');
  assert.equal(diagram.theme, 'paper');
  assert.deepEqual(diagram.nodes[0].attributes, ['theme pastel']);
  assert.deepEqual(diagram.edges.map(({ from, to }) => [from, to]), [['theme', 'Desk']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact theme like JSON`, async () => {
    const options = { renderer, metadata: false };
    const diagram = parseText(source);
    const { svg } = await render(source, options);
    assert.equal(diagram.theme, 'chalk');
    assert.equal(svg, (await render(diagram, options)).svg);
    assert.match(svg, /<rect[^>]+width="100%"[^>]+fill="#22352e"/);
    assert.match(svg, /Dock released/);
  });
}
