import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const title = 'title Handoff';
const legend = 'legend All records checked';
const rule = (target, style, stereotype) => ({ selector: { target, cascade: 'source-order', ...(stereotype && { stereotype }) }, style });
const paths = (view, role) => {
  const root = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
  const group = Array.from(root.getElementsByTagName('g')).find(node => node.getAttribute('data-document-block') === role);
  return group ? Array.from(group.getElementsByTagName('path')) : [];
};

test('Named title blocks preserve independent fill, outline and thickness', async () => {
  const source = 'skinparam Title {\n  BackgroundColor Gold\n  BorderColor Navy\n  BorderThickness 2\n}\n' + title;
  assert.deepEqual(parseDiagram(source).styleRules, [rule('title-frame', { background: 'gold' }),
    rule('title-frame', { color: '#000080' }), rule('title-frame', { width: 2 })]);
  const drawing = await render(source);
  assert.ok(paths(drawing, 'title').some(node => node.getAttribute('fill') === '#ffd700'));
  assert.ok(paths(drawing, 'title').some(node => node.getAttribute('stroke') === '#000080' && node.getAttribute('stroke-width') === '2'));
});

test('Unnamed legacy blocks retain the complete annotation property names', () => {
  const source = 'skinparam {\n  titleBackgroundColor Gold\n  legendBorderColor Blue\n}\n' + title + '\n' + legend;
  assert.deepEqual(parseDiagram(source).styleRules, [rule('title-frame', { background: 'gold' }), rule('legend-frame', { color: '#0000ff' })]);
});

test('Named block and field qualifiers remain inactive on metadata', async () => {
  const source = 'skinparam title<<Audit>> {\n  BackgroundColor Gold\n  BorderColor<<Draft>> DarkGreen\n}\n' + title;
  assert.deepEqual(parseDiagram(source).styleRules, [rule('title-frame', { background: 'gold' }, 'Audit'),
    rule('title-frame', { color: '#006400' }, 'Audit')]);
  assert.equal((await render(source)).document.blocks[0].framed, false);
});

test('Legacy block aliases keep their own no-op diagnostics', () => {
  const source = 'skinparam Header {\n BackgroundColor Ivory\n}\nskinparam Legend {\n LineColor darkgreen\n LineStyle dotted\n}\n' + legend;
  const result = compileText(source);
  assert.ok(result.ok);
  assert.equal(result.input.styleRules, undefined);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line]), [2, 5, 6].map(line => ['text-style-noop', line]));
});

test('Legacy block opening, property and closure failures keep specific locations', () => {
  for (const [source, line, pattern] of [
    ['skinparam title { BackgroundColor Gold }', 1, /separate lines/],
    ['skinparam title {\n  BorderColor\n}', 2, /Malformed skinparam/],
    ['skinparam title {\n  BackgroundColor: Gold;\n}', 2, /Malformed skinparam/],
    ['skinparam title {\n  BackgroundColor Gold\n' + title, 1, /Unclosed skinparam/],
  ]) {
    const result = validate(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics.at(-1).code, 'text-syntax');
    assert.equal(result.diagnostics.at(-1).location.line, line);
    assert.match(result.diagnostics.at(-1).message, pattern);
  }
});

test('A named block in an include retains its physical field and gradient stop locations', () => {
  const result = compileText('!include paper.ink\n' + legend, {
    sourceName: 'sheet.ink', include: createMemoryIncludeResolver({
      'paper.ink': 'skinparam legend {\n  BackgroundColor red|white\n}',
    }),
  });
  assert.ok(result.ok);
  const origin = column => ({ file: 'paper.ink', line: 2, column, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }] });
  assert.deepEqual(result.sourceMap['styleRules.0'], origin(3));
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.from'], origin(19));
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.to'], origin(23));
});

test('Named blocks do not interfere with Sequence family selection', async () => {
  const source = 'skinparam legend {\n  BorderColor DarkGreen\n}\nSender -> Receiver: Dispatch\n' + legend;
  assert.equal(parseDiagram(source).type, 'sequence');
  assert.ok(paths(await render(source), 'legend').some(node => node.getAttribute('stroke') === '#006400'));
});

test('The runnable named and unnamed blocks paint both annotations in each renderer', async () => {
  const source = await readFile(new URL('../examples/document-legacy-block.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.ok(paths(view, 'title').some(node => node.getAttribute('stroke') === '#34566d'));
    assert.ok(paths(view, 'legend').some(node => node.getAttribute('fill').startsWith('url(')));
  }
});
