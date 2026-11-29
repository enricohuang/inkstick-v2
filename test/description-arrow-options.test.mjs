import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/description-arrow-options.ink', import.meta.url), 'utf8');

for (const renderer of rendererNames) {
  test(`${renderer} lowers description layers to one pen and one relationship`, async () => {
    const drawing = await render(source, { renderer, metadata: false });
    const [first, second] = drawing.layout.edges.map(({ edge }) => edge);
    assert.equal(first.kind, 'dependency');
    assert.deepEqual(first.style, { color: '#358367', width: 3, line: 'dotted' });
    assert.deepEqual(second.style, { color: '#365eaa', line: 'bold' });
    assert.match(drawing.svg, /stroke="#358367"/);
    assert.doesNotMatch(drawing.svg, /stroke="#7652a1"/);
    assert.doesNotMatch(drawing.svg, /data-arrow-shaft/);
  });
}

test('the first authored color and final shared fields keep their own source origins', () => {
  const compiled = compileText(source, { sourceName: 'intake.ink' });
  assert.equal(compiled.ok, true);
  const fields = { color: '#358367', width: 'thickness=3', line: 'dotted' };
  for (const [field, token] of Object.entries(fields)) {
    const position = compiled.sourceMap['edges.0.style.' + field];
    assert.equal(position.file, 'intake.ink');
    const line = source.split('\n')[position.line - 1];
    assert.equal(line.slice(position.column - 1, position.column - 1 + token.length), token);
  }
  assert.deepEqual(exportXmi(source).model.edges.map(edge => edge.style),
    compiled.input.edges.map(edge => edge.style));
});

test('Class, Object and State bracket syntax locates the unsupported separator', () => {
  for (const kind of ['class', 'object', 'state']) {
    const result = validate(kind + ' A\n' + kind + ' B\nA -[#358367;#7652a1]-> B\n');
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-unsupported');
    assert.equal(result.diagnostics[0].location.column, 12);
    assert.match(result.diagnostics[0].message, /Semicolon arrow expressions/);
  }
});

test('later color names are inert after a valid color and the hidden choice persists', () => {
  const result = validate('component A\ncomponent B\nA -[#358367,hidden;#notacolor,dashed]-> B\n');
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.edges[0].style, { color: '#358367', line: 'dashed', hidden: true });
});
