import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { compileText, parseDiagram, render, validateDocumentSet } from '@inkstick/core';

const rule = background => ({ selector: { target: 'page', cascade: 'source-order' }, style: { background } });
const gradient = (from, to, direction) => ({ kind: 'linear-gradient', from, to, direction });
const pixel = svg => [...new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels.subarray(0, 4)];

test('Four source gradient separators keep the same canonical page rule and precise stop locations', () => {
  for (const [separator, direction] of [['|', 'horizontal'], ['-', 'vertical'], ['/', 'diagonal-down'], ['\\', 'diagonal-up']]) {
    const paint = '#F00' + separator + '#00F', line = '  skinparam BackgroundColor ' + paint;
    const result = compileText(line + '\nclass Depot');
    assert.ok(result.ok);
    assert.deepEqual(result.input.styleRules, [rule(gradient('#FF0000', '#0000FF', direction))]);
    assert.equal(result.sourceMap['styleRules.0.style.background.from'].column, line.indexOf('F00') + 1);
    assert.equal(result.sourceMap['styleRules.0.style.background.to'].column, line.lastIndexOf('#') + 1);
  }
});

test('Rule ordering preserves each declaration and paints the last matching skin rule', async () => {
  const input = 'skinparam BackgroundColor LightSteelBlue\nskinparam backgroundcolor ivory\nclass Depot';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules, [rule('#b0c4de'), rule('#fffff0')]);
  assert.equal(model.pageStyle, undefined);
  assert.deepEqual(pixel((await render(input)).svg), [255, 255, 240, 255]);
});

test('Canonical page rules honor matching diagram scope, cascade mode and explicit paint', async () => {
  const input = {
    type: 'class', nodes: [{ id: 'Depot', kind: 'class' }],
    styleRules: [
      { selector: { target: 'page', diagram: 'class' }, style: { background: 'red' } },
      { selector: { target: 'page', diagram: 'sequence' }, style: { background: 'blue' } },
      rule('green'),
    ],
  };
  assert.deepEqual(pixel((await render(input)).svg), [255, 0, 0, 255]);
  assert.deepEqual(pixel((await render({ ...input, pageStyle: { background: 'gold' } })).svg), [255, 215, 0, 255]);
  const later = { selector: { target: 'page', cascade: 'specificity' }, style: { background: 'blue' } };
  assert.deepEqual(pixel((await render({ ...input, styleRules: [...input.styleRules, later] })).svg), [0, 0, 255, 255]);
});

test('Compact style rules work across classifier, Sequence and Activity boundaries', () => {
  const paint = 'skinparam BackgroundColor #CornflowerBlue\\Transparent\n';
  for (const [body, family] of [
    ['package Yard {\nclass Depot\n}', 'class'],
    ['Clerk -> Desk: Review', 'sequence'],
    ['start\nif (Ready) then (yes)\n:Ship;\nendif\nstop', 'activity'],
  ]) {
    const authored = compileText(paint + body);
    assert.ok(authored.ok, JSON.stringify(authored.diagnostics));
    assert.deepEqual(authored.input.styleRules, [rule(gradient('cornflowerblue', 'transparent', 'diagonal-up'))]);
    assert.equal(authored.input.type, family);
  }
  const nested = compileText('package Yard {\n  skinparam BackgroundColor red\nclass Depot\n}');
  assert.ok(nested.ok);
  assert.deepEqual(nested.input.styleRules, [rule('#ff0000')]);
});

test('Member and message captions remain literal, and structural newpage retains its own background', () => {
  const field = parseDiagram('class Depot {\nskinparam BackgroundColor red\n}');
  assert.equal(field.styleRules, undefined);
  assert.deepEqual(field.nodes[0].attributes, ['skinparam BackgroundColor red']);
  const message = parseDiagram('Clerk -> Desk: skinparam BackgroundColor blue');
  assert.equal(message.styleRules, undefined);
  assert.equal(message.events[0].label, 'skinparam BackgroundColor blue');
  const result = validateDocumentSet('skinparam BackgroundColor red\nclass A\nnewpage\nclass B');
  assert.ok(result.ok);
  assert.deepEqual(result.documentSet.documents.map(({ diagram }) => diagram.styleRules), [[rule('#ff0000')], undefined]);
});

test('Malformed gradient stops point to the authored token, including in source includes', () => {
  const line = '  SKINPARAM BackgroundColor #red/UnknownColor';
  const resolver = ({ target }) => target === 'paint.ink' ? { id: target, source: line } : undefined;
  const source = compileText('!include paint.ink\nclass Yard', { include: resolver });
  assert.equal(source.ok, false);
  assert.equal(source.diagnostics[0].code, 'text-syntax');
  assert.match(source.diagnostics[0].message, /Unknown gradient color UnknownColor/);
  const { file, column, line: number } = source.diagnostics[0].location;
  assert.deepEqual({ file, column, number }, { file: 'paint.ink', column: line.indexOf('UnknownColor') + 1, number: 1 });
  for (const [value, expected] of [
    ['#red/', /needs two color stops/], ['#red/blue/green', /exactly two color stops/], ['#red / blue', /no spaces/], ['', /needs a value/],
  ]) {
    const result = compileText('skinparam BackgroundColor ' + value + '\nclass Yard');
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, expected);
  }
});

test('Unnamed skinparam blocks keep the page paint and title fill distinct', () => {
  const result = compileText('skinparam {\n  BackgroundColor #red|white\n  TitleBackgroundColor Gold\n}\ntitle Depot\nclass Lot');
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules, [
    rule(gradient('red', 'white', 'horizontal')),
    { selector: { target: 'title-frame', cascade: 'source-order' }, style: { background: 'gold' } },
  ]);
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.to'], { line: 2, column: 24 });
});

test('A qualified legacy background validates without affecting the sheet', () => {
  const result = compileText('skinparam {\n  BackgroundColor<<Ready>> Red\n  Margin 19\n}\nclass Depot');
  assert.ok(result.ok);
  assert.equal(result.input.styleRules, undefined);
  assert.deepEqual(result.diagnostics.map(d => [d.code, d.location.line]), [['text-style-noop', 3]]);
  const invalid = compileText('skinparam BackgroundColor<<Ready>> nosuchcolor\nclass Depot');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics.at(-1).code, 'text-syntax');
});

test('The grouped sheet example renders a gradient, perimeter and caption through both backends', async () => {
  const source = await readFile(new URL('../examples/document-legacy-sheet.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(source, { renderer });
    assert.match(result.svg, /stop-color="#d8ece0"/);
    assert.match(result.svg, /data-page-border="true"/);
    assert.match(result.svg, /Dispatch sheet/);
  }
});

test('The runnable compact example emits its measured page paint in both render styles', async () => {
  const source = await readFile(new URL('../examples/page-background.ink', import.meta.url), 'utf8');
  const model = parseDiagram(source);
  assert.deepEqual(model.styleRules, [rule(gradient('#edf5ff', '#d8ece0', 'diagonal-down'))]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(source, { renderer });
    assert.match(image.svg, /linearGradient id="inkstick-gradient-[a-f0-9]+"/);
    assert.match(image.svg, /stop-color="#d8ece0"/);
  }
});
