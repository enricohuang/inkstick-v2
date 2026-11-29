import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-divider-style-source.ink', import.meta.url), 'utf8');
const sequence = [ 'Desk -> Tray: Verify receipt', '== Archive the signed receipt ==', 'Tray --> Desk: Confirm custody' ];
const source = (...lines) => [...lines, ...sequence].join('\n') + '\n';
const css = (...fields) => ['<style>', 'sequenceDiagram { separator {', ...fields, '} }', '</style>'];
const row = drawing => drawing.layout.rows.find(item => item.event.type === 'divider');
const badge = drawing => Array.from(new DOMParser().parseFromString(drawing.svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(node => node.getAttribute('data-event') === 'divider');

for (const authored of [css('BackgroundColor #e4eef8'), ['skinparam SequenceDividerBackgroundColor #e4eef8'],
  ['skinparam sequence {', '  DividerBackgroundColor #e4eef8', '}']]) {
  test(`the divider background from ${authored[0]} paints its badge and band`, () => {
    const parsed = parseSequenceText(source(...authored));
    assert.deepEqual(parsed.styleRules.map(({ selector, style }) => [selector.target, selector.diagram, selector.cascade, style]), [
      ['divider-frame', 'sequence', 'source-order', { background: '#e4eef8' }],
      ['divider-fill', 'sequence', 'source-order', { background: '#e4eef8' }],
    ]);
  });
}

test('CSS and skin rules compete in source order and preserve other caption properties', async () => {
  const input = source('skinparam SequenceDividerFontStyle bold', 'skinparam SequenceDividerFontColor #164469',
    ...css('FontColor #651c24', 'FontSize 22', 'FontStyle italic'));
  const selected = row(await render(input));
  assert.deepEqual(selected.event.style.text, { size: 22, color: '#651c24', bold: false, italic: true });
});

test('an expanded separator rule keeps its declaration, value and call locations', () => {
  const line = '  separator { FontColor $tone }';
  const input = source('!procedure $paint($tone)', '<style>', line, '</style>', '!endprocedure', '$paint("#164469")');
  const result = compileText(input, { sourceName: 'stages.ink' });
  assert.ok(result.ok);
  const location = column => ({ line: 3, column, file: 'stages.ink',
    expansionTrace: [{ line: 6, column: 1, file: 'stages.ink' }] });
  assert.deepEqual(result.sourceMap['styleRules.0'], location(line.indexOf('{') + 2));
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.color'], location(line.indexOf('$tone') + 1));
});

test('recognized divider no-ops warn at their properties', () => {
  const input = source(...css('LineStyle dashed', 'MaximumWidth 120'), 'skinparam SequenceDividerLineStyle dashed');
  const result = validate(input, { sourceName: 'stages.ink' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(issue => [issue.code, issue.location.line, issue.location.column]), [
    ['text-style-noop', 3, 1], ['text-style-noop', 4, 1], ['text-style-noop', 7, 1],
  ]);
  assert.deepEqual(parseSequenceText(input).styleRules.map(item => item.style), [{ line: 'solid' }]);
});

test('class and stereotype-qualified rules remain canonical and inactive for an unqualified divider', async () => {
  const authored = source('<style>', 'classDiagram { separator { FontSize 23 } }',
    'sequenceDiagram { separator { .archival { FontSize 22 } } }', '</style>');
  const parsed = parseSequenceText(authored);
  assert.deepEqual(parsed.styleRules.map(item => item.selector.diagram), ['class', 'package', 'profile', 'composite-structure', 'sequence']);
  assert.equal(parsed.styleRules.at(-1).selector.stereotype, 'archival');
  assert.equal(row(await render(authored)).event.style, undefined);
});

test('an inline caption control overrides the matching separator alignment', async () => {
  const input = [...css('HorizontalAlignment right'), 'Desk -> Tray: Verify receipt',
    String.raw`== Archive\lRecord the date ==`, 'Tray --> Desk: Confirm custody'].join('\n');
  assert.deepEqual(row(await render(input)).event.style.text, { alignment: 'left' });
});

for (const renderer of rendererNames) {
  test(`${renderer} paints the divider source example through the versioned model`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    assert.equal(drawing.svg, (await render(parseSequenceText(example), options)).svg);
    assert.deepEqual(row(drawing).lines, ['Archive the signed receipt', 'Record the filing date']);
    const group = badge(drawing);
    const texts = Array.from(group.getElementsByTagName('text'));
    assert.ok(texts.every(text => text.getAttribute('font-family') === 'Inkstick Mono'
      && text.getAttribute('font-size') === '21' && text.getAttribute('fill') === '#164469'));
    assert.ok(texts.every(text => Number(text.getAttribute('stroke-width')) === 0.945));
    assert.match(group.toString(), /stroke-dasharray="7 2"/);
    const underlays = Array.from(group.getElementsByTagName('*')).filter(node => node.getAttribute('fill') === '#e4eef8');
    assert.ok(underlays.length >= 2);
  });
}
