import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';
import { DOMParser } from '@xmldom/xmldom';

const source = await readFile(new URL('../examples/graph-head-color-source.ink', import.meta.url), 'utf8');
const graph = 'class Reception\nclass Ledger\nReception --> Ledger: Record return\n';
const headCss = (value, scope = '') =>
  '<style>\n' + (scope ? scope + ' { ' : '') + 'Arrow { HeadColor ' + value + '; }' +
  (scope ? ' }' : '') + '\n</style>\n';

test('compact head paint captures each preceding declaration at its value or CSS field', () => {
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.edges.map(edge => edge.style?.headColor), [undefined, '#6c46a0', '#437dad', 'none']);
  const gradient = { kind: 'linear-gradient', from: '#437dad', to: '#9b6d25', direction: 'horizontal' };
  assert.deepEqual(compiled.input.edges.map(edge => edge.style?.headGradient), [undefined, undefined, gradient, undefined]);
  assert.equal(compiled.sourceMap['edges.1.style.headColor'].line, 10);
  assert.equal(compiled.sourceMap['edges.2.style.headColor'].column, 26);
  assert.deepEqual(compiled.sourceMap['edges.2.style.headGradient'], compiled.sourceMap['edges.2.style.headColor']);
  assert.equal(compiled.sourceMap['edges.3.style.headColor'].column, 13);
  assert.deepEqual(exportXmi(source).model.edges.map(edge => edge.style?.headColor),
    [undefined, '#6c46a0', '#437dad', 'none']);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints independent graph heads and keeps suppressed marker metadata`, async () => {
    const { svg } = await render(source, { renderer, metadata: false });
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g')).filter(node => node.hasAttribute('data-edge'));
    const strokes = group => Array.from(group.getElementsByTagName('*'))
      .filter(shape => shape.hasAttribute('stroke')).map(shape => shape.getAttribute('stroke'));
    assert.ok(strokes(groups[1]).includes('#6c46a0'));
    assert.ok(strokes(groups[1]).includes('#358367'));
    assert.ok(strokes(groups[2]).some(color => color?.startsWith('url(#inkstick-gradient-')));
    assert.equal(groups[3].getAttribute('data-target-marker'), 'open');
    assert.ok(strokes(groups[3]).every(color => color === '#358367' || color === 'none'));
  });
}

test('fallback and unconsumed qualifications produce located diagnostics', () => {
  const style = headCss('unrecognized|#9b6d25') + headCss('#6c46a0', '.priority');
  const result = validate(style + graph, { sourceName: 'receipts.ink' });
  assert.equal(result.ok, true);
  assert.equal(result.diagram.edges[0].style.headColor, '#ffffff');
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line, row.location.file]),
    [['text-style-noop', 2, 'receipts.ink'], ['text-style-noop', 5, 'receipts.ink']]);
  assert.match(result.diagnostics[0].message, /native white fallback/);
  assert.match(result.diagnostics[1].message, /matches no relationship style class/);
});

test('Sequence and Timing preserve their line paints with located head-property feedback', () => {
  const heading = 'skinparam ArrowHeadColor none\n';
  const sequence = validate(heading + 'participant A\nparticipant B\nA -> B: Record\n');
  const timing = validate(headCss('red') + 'robust "Receipt" as R\n@0\nR is waiting\n@20\nR is sent\n');
  for (const result of [sequence, timing]) {
    assert.equal(result.ok, true);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.match(result.diagnostics[0].message, /no native effect in this diagram dialect/);
  }
  assert.equal(sequence.diagnostics[0].location.column, 26);
  assert.equal(timing.diagnostics[0].location.column, 8);
});

test('workflow connectors capture source changes at their destination event', () => {
  const result = validate('start\n:File receipt;\nskinparam ArrowHeadColor teal\n:Issue ticket;\nstop\n');
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.edges.map(edge => edge.style?.headColor), [undefined, '#008080', '#008080']);
});
