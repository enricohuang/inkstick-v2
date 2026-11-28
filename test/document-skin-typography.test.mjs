import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render } from '@inkstick/core';

const title = 'title Pickup roster';
const rule = (target, text, stereotype) => ({
  selector: { target, cascade: 'source-order', ...(stereotype && { stereotype }) }, style: { text },
});
const textNode = (view, label) => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'))
  .find(node => node.textContent === label);

test('Flat legacy font declarations create independent canonical typography fields', () => {
  const result = compileText('skinparam TitleFontColor DarkGreen\nskinparam HeaderFontColor Navy\n' +
    'skinparam FooterFontStyle italic\nskinparam CaptionFontSize 19\n' + title);
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules, [
    rule('title', { color: '#006400' }), rule('header', { color: '#000080' }),
    rule('footer', { bold: false, italic: true }), rule('caption', { size: 19 }),
  ]);
  assert.deepEqual(result.diagnostics, []);
});

test('Legacy named blocks mix typography and frame fields in source order', () => {
  const source = 'skinparam Title {\n  FontColor Maroon\n  BackgroundColor Gold\n  FontSize 24\n}\n' +
    'skinparam {\n  TitleFontStyle +725\n}\n' + title;
  assert.deepEqual(parseDiagram(source).styleRules, [
    rule('title', { color: '#800000' }),
    { selector: { target: 'title-frame', cascade: 'source-order' }, style: { background: 'gold' } },
    rule('title', { size: 24 }), rule('title', { weight: 725, italic: false }),
  ]);
});

test('Legacy emphases and colors keep their own quotation and separator rules', async () => {
  const source = 'skinparam TitleFontStyle "bold"\nskinparam TitleFontColor #?navy::ivory:\n' +
    'skinparam TitleBackgroundColor Black\nskinparam LegendFontColor "navy"\n' +
    title + '\nlegend Read carefully';
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.line]), [
    ['text-style-noop', 1], ['text-style-noop', 4],
  ]);
  assert.deepEqual(result.input.styleRules.at(-1), rule('legend', { color: '#ffffff' }));
  assert.equal(textNode(await render(source), 'Pickup roster').getAttribute('fill'), '#fffff0');
  const invalid = compileText('skinparam TitleFontColor #?navy:UnknownColor\n' + title);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics.at(-1).code, 'text-syntax');
});

test('A later legacy plain weight clears stylesheet emphasis while keeping its font size', async () => {
  const source = '<style>\ntitle { FontStyle 775; FontSize 26; }\n</style>\n' +
    'skinparam TitleFontStyle plain\n' + title;
  const element = textNode(await render(source), 'Pickup roster');
  assert.equal(element.getAttribute('font-size'), '26');
  assert.ok(!['bold', '775'].includes(element.getAttribute('font-weight')));
  assert.equal(element.hasAttribute('stroke'), false);
});

test('Only an applicable legacy size winner can report an overflow error', () => {
  const first = 'skinparam TitleFontSize 2147483648\n';
  const qualified = 'skinparam TitleFontSize<<Audit>> 28\n';
  const invalid = compileText(first + qualified + title);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics.at(-1).code, 'text-syntax');
  const result = compileText(qualified + 'skinparam TitleFontSize<<Audit>> 2147483648\n' +
    'skinparam TitleFontSize +1.7px\n' + title);
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules.map(item => item.style.text.size), [28, 14, 17]);
  assert.ok(result.diagnostics.every(item => item.code === 'text-style-noop'));
});

test('The block stereotype qualifies its font and leaves the metadata unchanged', async () => {
  const source = 'skinparam title<<Audit>> {\n  FontColor<<Private>> Navy\n  FontSize 99\n}\n' + title;
  assert.deepEqual(parseDiagram(source).styleRules, [
    rule('title', { color: '#000080' }, 'Audit'), rule('title', { size: 99 }, 'Audit'),
  ]);
  assert.equal((await render(source)).svg, (await render(title)).svg);
});

test('Included legacy font rules and deferred errors retain physical origins', () => {
  const options = {
    sourceName: 'roster.ink', include: createMemoryIncludeResolver({
      'type.ink': 'skinparam title {\n  FontColor Navy\n  FontSize 2147483648\n}',
    }),
  };
  const origin = (line, column) => ({
    file: 'type.ink', line, column, expansionTrace: [{ file: 'roster.ink', line: 1, column: 1 }],
  });
  const result = compileText('!include type.ink\n' + title, options);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.at(-1).location, origin(3, 3));
  const override = compileText('!include type.ink\nskinparam TitleFontSize 24\n' + title, options);
  assert.ok(override.ok);
  assert.deepEqual(override.sourceMap['styleRules.0.style.text.color'], origin(2, 13));
});

test('The runnable legacy font example measures and draws its text through both renderers', async () => {
  const source = await readFile(new URL('../examples/document-legacy-type.ink', import.meta.url), 'utf8');
  const model = parseDiagram(source);
  assert.equal(model.type, 'sequence');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.equal(textNode(view, 'Dispatch review').getAttribute('fill'), '#fffff0');
    assert.equal(textNode(view, 'Dispatch review').getAttribute('font-size'), '28');
    assert.equal(textNode(view, 'Incoming parcels').getAttribute('font-size'), '18');
    assert.equal(view.svg, (await render(model, { renderer })).svg);
  }
});
