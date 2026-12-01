import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText } from '@inkstick/core';

const cases = [
  ['Reader ()-left- Transfer', 8, 'text-syntax', /relationship decoration/],
  ['Transfer --up-() Reader', 12, 'text-syntax', /direction keywords/],
  ['Reader ()[#blue]-- Transfer', 8, 'text-unsupported', /compact interface arrow/],
  ['Transfer -[hidden]-() Reader', 10, 'text-syntax', /bracket styles/],
  ['Reader ()-- Transfer #teal', 22, 'text-syntax', /trailing paint/],
  ['Reader ()-- Transfer [[https://example.org/transfer]] : details', 22, 'text-syntax', /whole-link/],
  ['Reader ()-- Transfer :', 22, 'text-syntax', /must not be empty/],
  ['Reader [dock] ()-- Transfer', 8, 'text-syntax', /qualifier captions/],
  ['Reader ()-- [dock] Transfer', 13, 'text-syntax', /qualifier captions/],
  ['Reader "dock"/1 ()-- Transfer', 8, 'text-syntax', /paired role captions/],
  ['Reader <<Dock ()-- Transfer', 8, 'text-syntax', /Unclosed anonymous-interface stereotype/],
  ['Reader ()-- Transfer <<Dock', 22, 'text-syntax', /Unclosed anonymous-interface stereotype/],
  ['Reader () -- Transfer', 8, 'text-unsupported', /compact interface arrow/],
  ['Reader ()--() Transfer', 12, 'text-syntax', /names cannot be empty/],
  ['Reader ()--', 12, 'text-syntax', /element source name/],
];

test('disallowed anonymous stem forms report their physical token and a correction hint', () => {
  for (const [row, column, code, message] of cases) {
    const result = compileText(`class Transfer\n${row}`);
    assert.ok(!result.ok, row);
    assert.equal(result.diagnostics[0].code, code, row);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column }, row);
    assert.match(result.diagnostics[0].message, message, row);
    assert.ok(result.diagnostics[0].hint, row);
  }
});

test('rich caption markup and extra adjacent right qualifiers keep the supported anonymous stem', () => {
  const result = compileText('class Transfer\nReader ()-- Transfer <<Desk>> <<North>> : <color:blue>hold</color>');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.edges[0].label, '<color:blue>hold</color>');
  assert.equal(result.input.nodes[1].stereotype, undefined);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.column]), [['text-notation-noop', 22]]);
});

test('ordinary arrow styles and classifier-body text retain their original readers', () => {
  const result = compileText('class Transfer {\n  Reader ()-- Transfer ##\n}\nclass Gate\nTransfer -[#red]-> Gate');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.edges.length, 1);
  assert.equal(result.input.edges[0].style.color, '#ff0000');
  assert.ok(result.input.nodes[0].operations.length + result.input.nodes[0].attributes.length > 0);
});
