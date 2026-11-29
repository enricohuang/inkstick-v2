import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/activity-colored-arrows.ink', import.meta.url), 'utf8');
const style = { parallel: { gap: 7, shafts: [
  { color: '#b62531', line: 'dashed' }, { color: '#365eaa', line: 'dotted' },
] } };

test('Activity arrow annotations carry paint and captions onto the following connector', () => {
  const result = compileText(source, { sourceName: 'intake.ink' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges.map(edge => [edge.kind, edge.label, edge.style]), [
    ['control-flow', 'Review both copies', style],
    ['control-flow', undefined, { color: '#378668' }],
    ['control-flow', 'Apply final status', { color: '#7652a1', line: 'bold' }],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.label'], { line: 3, column: 1, file: 'intake.ink' });
  assert.deepEqual(result.sourceMap['edges.0.style.parallel.gap'], { line: 1, column: 1, file: 'intake.ink' });
  const at = result.sourceMap['edges.0.style.parallel.shafts.1.color'];
  assert.equal(source.split('\n')[at.line - 1].slice(at.column - 1, at.column + 6), '#365eaa');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the colored Activity connector with one route identity`, async () => {
    const result = await render(source, { renderer, metadata: false });
    assert.equal(result.layout.edges.length, 3);
    assert.match(result.svg, /data-arrow-shaft="0"[^>]*data-shaft-color="#b62531"/);
    assert.match(result.svg, /data-arrow-shaft="1"[^>]*data-shaft-color="#365eaa"/);
    assert.match(result.svg, /stroke="#378668"/);
  });
}

test('the last pending annotation replaces the earlier caption and paint', () => {
  const input = 'start\n-[#b62531;#365eaa]-> Draft;\nlink #378668\n:Read form;\nstop\n';
  const result = validate(input);
  assert.equal(result.ok, true);
  const edge = result.diagram.edges[0];
  assert.equal(edge.label, undefined);
  assert.deepEqual(edge.style, { color: '#378668' });
});

test('a later separation sets the document-wide clear gap and retains its origin', () => {
  const input = 'start\n-[#b62531;#365eaa]->\n:Read form;\nstop\nskinparam colorArrowSeparationSpace 6\n';
  const result = compileText(input);
  assert.equal(result.input.edges[0].style.parallel.gap, 6);
  assert.equal(result.sourceMap['edges.0.style.parallel.gap'].line, 5);
});

test('literal fallback and unknown color diagnostics preserve their source positions', () => {
  const literal = validate('start\n-[#b62531;blue]-> Review;\n:Read form;\nstop\n');
  assert.equal(literal.ok, true);
  assert.equal(literal.diagram.nodes[1].label, '[#b62531;blue]-> Review;');
  const unknown = validate('start\n-[#b62531;#notacolor]-> Review;\n:Read form;\nstop\n');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.diagnostics[0].location.column, 11);
  assert.match(unknown.diagnostics[0].message, /Unknown arrow color/);
});

test('an annotation after a final node retains the existing control flow with a warning', () => {
  const result = validate('start\n:Read form;\nstop\n-[#b62531]-> Late paint;\n');
  assert.equal(result.ok, true);
  assert.equal(result.diagram.edges.length, 2);
  assert.equal(result.diagnostics[0].code, 'text-arrow-noop');
  assert.equal(result.diagnostics[0].location.line, 4);
});

test('an explicit shaft color clears both gradients and leaves the colorless slot inherited', async () => {
  const input = '<style>\nArrow { LineColor #437dad|#9b6d25; HeadColor #7620ac; }\n</style>\n' +
    'start\n-[#358367;dotted]->\n:Read form;\nstop\n';
  const compiled = compileText(input);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.edges[0].style, { parallel: { shafts: [
    { color: '#358367', strokeGradient: null, headGradient: null }, { line: 'dotted' },
  ], gap: 0 } });
  assert.equal(compiled.input.edges[1].style.headColor, '#7620ac');
  assert.equal(compiled.sourceMap['edges.0.style.parallel.shafts.0.strokeGradient'].column, 3);
  const drawing = await render(input, { metadata: false });
  assert.match(drawing.svg, /data-arrow-shaft="1"/);
  assert.match(drawing.svg, /stop-color="#9b6d25"/);
});
