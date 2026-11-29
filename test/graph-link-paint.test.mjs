import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/graph-link-paint.ink', import.meta.url), 'utf8');
const styles = [
  { color: '#358367', line: 'dotted', text: { color: '#7652a1' } },
  { color: '#358367', line: 'dashed', width: 3 },
  { color: '#2d7085' },
];

test('paint suffixes compose with URLs, presentation groups and bracketed widths', () => {
  const compiled = compileText(source, { sourceName: 'returns.ink' });
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.edges.map(edge => edge.style), styles);
  assert.deepEqual(exportXmi(source).model.edges.map(edge => edge.style), styles);
  assert.deepEqual(compiled.input.edges[0].styleClasses, ['review']);
  assert.equal(compiled.input.edges[0].link.href, 'https://example.org/records');
  const lines = source.split('\n');
  for (const [field, token] of [['color', '358367'], ['line', 'line.dotted'], ['text.color', '7652a1']]) {
    const origin = compiled.sourceMap['edges.0.style.' + field];
    assert.equal(origin.file, 'returns.ink');
    assert.equal(lines[origin.line - 1].slice(origin.column - 1, origin.column - 1 + token.length), token);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} paints relationship captions and shafts independently`, async () => {
    const result = await render(source, { renderer, metadata: false });
    assert.deepEqual(result.layout.edges.map(({ edge }) => edge.style), styles);
    assert.match(result.svg, /stroke="#358367"/);
    assert.match(result.svg, /stroke="#2d7085"/);
    assert.match(result.svg, /fill="#7652a1"[^>]*>File the receipt/);
  });
}

test('unknown color properties and unsupported fill surfaces emit source warnings', () => {
  const graph = 'class A\nclass B\nA --> B #back:teal;text:unrecognized;line:358367 : Receipt';
  const result = validate(graph);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.edges[0].style, { color: '#358367' });
  assert.deepEqual(result.diagnostics.map(row => row.code),
    ['text-relationship-paint-noop', 'text-relationship-paint-noop']);
  assert.match(result.diagnostics[0].message, /no fill surface/);
  assert.match(result.diagnostics[1].message, /no paint effect/);
});

test('semicolon paint uses a separate caption delimiter and yields a located error when attached', () => {
  const prefix = 'class A\nclass B\nA --> B #358367;line.dashed';
  assert.equal(validate(prefix + ' : Receipt').ok, true);
  const malformed = validate(prefix + ': Receipt');
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.match(malformed.diagnostics[0].message, /Malformed inline relationship color/);
});

test('a tagged link keeps the paint before its whole-relationship URL', () => {
  const prefix = 'class A\nclass B\nA --> B ';
  const text = prefix + '[[https://example.org/records]] #teal <<review>> : Receipt';
  const invalid = validate(text);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].message, 'A link selector requires paint before its hyperlink.');
  assert.equal(invalid.diagnostics[0].location.column, 9);
  const untagged = validate(prefix + '[[https://example.org/records]] #teal : Receipt');
  assert.equal(untagged.ok, true);
  assert.equal(untagged.diagram.edges[0].style.color, '#008080');
});
