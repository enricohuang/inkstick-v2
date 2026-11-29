import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-inline-shafts.ink', import.meta.url), 'utf8');

test('bracketed graph options retain semantic direction and physical field origins', () => {
  const compiled = compileText(example, { sourceName: 'returns.ink' });
  assert.equal(compiled.ok, true);
  const edges = compiled.input.edges;
  assert.deepEqual(edges.map(edge => [edge.from, edge.to, edge.kind]), [
    ['Reception', 'Ledger', 'directed-association'], ['Vault', 'Ledger', 'directed-association'],
    ['Reception', 'Vault', 'directed-association'],
  ]);
  assert.deepEqual(edges.map(edge => edge.style), [
    { color: '#358367', line: 'dashed', width: 3 }, { color: '#7652a1' }, { hidden: true },
  ]);
  const text = example.split('\n');
  for (const [key, literal] of [['color', '#358367'], ['line', 'dashed'], ['width', 'thickness=3']]) {
    const origin = compiled.sourceMap['edges.0.style.' + key];
    assert.equal(origin.file, 'returns.ink');
    assert.equal(text[origin.line - 1].slice(origin.column - 1, origin.column - 1 + literal.length), literal);
  }
  assert.deepEqual(exportXmi(example).model.edges, edges);
});

for (const renderer of rendererNames) {
  test(`${renderer} uses the inline shaft paint and preserves the hidden route in layout`, async () => {
    const result = await render(example, { renderer, metadata: false });
    assert.equal(result.layout.edges.length, 3);
    assert.equal(result.layout.edges[2].edge.style.hidden, true);
    assert.match(result.svg, /stroke="#358367"/);
    assert.match(result.svg, /stroke="#7652a1"/);
    assert.match(result.svg, /stroke-dasharray="/);
    assert.doesNotMatch(result.svg, /data-edge="2"/);
    assert.match(result.svg, /Invisible placement/);
  });
}

test('a direct color supplies both inks and clears inherited gradients', async () => {
  const source = '<style>\nArrow { LineColor #5f487f|#d1b558; HeadColor #437dad|#9b6d25; }\n</style>\n' +
    'class Desk\nclass Ledger\nDesk -[#358367]-> Ledger: File receipt\n';
  const result = await render(source, { metadata: false });
  const pen = result.layout.edges[0].edge.style;
  assert.equal(pen.strokeGradient, null);
  assert.equal(pen.color, '#358367');
  assert.equal(pen.headGradient, null);
  assert.equal(pen.headColor, undefined);
  assert.doesNotMatch(result.svg, /stop-color="#d1b558"/);
  assert.doesNotMatch(result.svg, /stop-color="#9b6d25"/);
});

test('unknown options and malformed widths point at the incompatible token', () => {
  const prefix = 'class Desk\nclass Ledger\nDesk -[';
  const unknown = validate(prefix + 'dotty]-> Ledger');
  const invalid = validate(prefix + 'thickness=0]-> Ledger');
  assert.equal(unknown.ok, false);
  assert.equal(invalid.ok, false);
  assert.deepEqual([unknown.diagnostics[0].code, unknown.diagnostics[0].location.column], ['text-unsupported', 8]);
  assert.deepEqual([invalid.diagnostics[0].code, invalid.diagnostics[0].location.column], ['text-syntax', 8]);
});
