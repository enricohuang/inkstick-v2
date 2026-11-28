import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render } from '@inkstick/core';

const css = text => `<style>\n${text}\n</style>\n`;
const legend = 'legend Each sample has a storage drawer';
const box = (view, role = 'legend') => view.document.blocks.find(item => item.role === role);
const glyphs = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'));

test('Legend MaximumWidth lowers one finite integer and preserves measured renderer differences', async () => {
  const input = css('legend { MaximumWidth 108; }') + legend;
  assert.deepEqual(parseDiagram(input).styleRules[0].style.text, { wrapWidth: 108 });
  const paper = await render(input);
  const sketch = await render(input, { renderer: 'excalidraw' });
  assert.deepEqual(box(paper).lines, ['Each sample', 'has a storage', 'drawer']);
  assert.deepEqual(box(sketch).lines, ['Each sample', 'has a', 'storage', 'drawer']);
});

test('Quoted, signed and malformed source widths retain the observed fallbacks', () => {
  for (const [value, expected] of [['"118"', 118], ['-118', 118], ['12.5', 0], ['108px', 0]]) {
    const result = compileText(css(`legend { MaximumWidth ${value}; }`) + legend);
    assert.ok(result.ok);
    assert.equal(result.input.styleRules[0].style.text.wrapWidth, expected);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
  }
});

test('Source widths lower in declaration order after other typography and can reset at zero', async () => {
  const input = css('legend { MaximumWidth 108; FontSize 18; HorizontalAlignment center; MaximumWidth 0; }') + legend;
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules.map(row => row.style.text), [
    { size: 18 }, { alignment: 'center' }, { wrapWidth: 108 }, { wrapWidth: 0 },
  ]);
  const view = await render(input);
  assert.deepEqual(box(view).lines, ['Each sample has a storage drawer']);
  assert.equal(view.svg, (await render(model)).svg);
});

test('Family rules select legend layout and leave other metadata scopes inert', async () => {
  const screen = css('classDiagram { legend { MaximumWidth 108; } caption { HorizontalAlignment right; } }');
  const r = compileText(screen + 'class Sample\n' + legend);
  assert.ok(r.ok);
  assert.equal(r.diagnostics.length, 1);
  assert.deepEqual(r.input.styleRules.map(rule => rule.selector.diagram), ['class', 'package', 'profile', 'composite-structure']);
  assert.deepEqual(box(await render(screen + 'Source -> Target: Carry\n' + legend)).lines, ['Each sample has a storage drawer']);
  const ignored = compileText(css('title { MaximumWidth 10; }') + 'title Review');
  assert.ok(ignored.ok);
  assert.equal(ignored.input.styleRules, undefined);
  assert.equal(ignored.diagnostics[0].code, 'text-style-noop');
});

test('HorizontalAlignment changes rows within a right-placed block', async () => {
  const input = css('header { HorizontalAlignment "LeFt"; Padding 4 13 7 2; }') +
    'right header\nReceiving\nInternal review\nend header\nclass Sample';
  const view = await render(input);
  const header = box(view, 'header');
  assert.equal(header.alignment, 'right');
  assert.equal(header.textAlignment, 'left');
  assert.equal(header.x + header.width, view.width - 32);
  const starts = glyphs(view).filter(node => /^(Receiving|Internal review)$/.test(node.textContent))
    .map(node => Number(node.getAttribute('transform').match(/^translate\(([^ ]+)/)[1]));
  assert.deepEqual(starts, [header.x + 2, header.x + 2]);
});

test('Invalid ordinary annotation alignment has a located left fallback', () => {
  const result = compileText(css('title { HorizontalAlignment justify; }') + 'title Review');
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules[0].style.text, { alignment: 'left' });
  assert.equal(result.diagnostics[0].location.line, 2);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
});

test('Deferred widths retain physical include origins alongside earlier canonical typography', () => {
  const result = compileText('!include rules.ink\n' + legend, {
    sourceName: 'sheet.ink', include: createMemoryIncludeResolver({
      'rules.ink': css('  legend { MaximumWidth 108; FontSize 16; }'),
    }),
  });
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules.map(rule => rule.style.text), [{ size: 16 }, { wrapWidth: 108 }]);
  assert.deepEqual(result.sourceMap['styleRules.1.style.text.wrapWidth'], {
    file: 'rules.ink', line: 2, column: 25, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }],
  });
});

test('The runnable compact example wraps styled text within the right legend', async () => {
  const input = await readFile(new URL('../examples/document-wrap-source.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    const legend = box(view);
    assert.equal(legend.textAlignment, 'center');
    assert.equal(legend.x + legend.width, view.width - 32);
    assert.ok(legend.width <= 193);
    assert.ok(view.svg.includes('data-rich-block="heading"'));
  }
});
