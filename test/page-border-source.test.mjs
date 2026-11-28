import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseDiagram, render } from '@inkstick/core';

const source = (settings, body = 'class Order') => settings + '\n' + body;
const field = (name, value) => `skinparam diagramBorder${name} ${value}`;
const read = (settings, body) => compileText(source(settings, body));

test('Flat and nested declarations replace their own field and carry its authored location', () => {
  const settings = ['  ' + field('Color','red'), 'skinparam diagram {', '  BorderColor #Blue', '  BorderThickness .5', '}',
    '  ' + field('Thickness', '03.')].join('\n');
  const result = read(settings);
  assert.ok(result.ok);
  assert.deepEqual(result.input.pageStyle, { border: { color: '#0000ff', width: 3 } });
  const [,, color,,, width] = settings.split('\n');
  assert.deepEqual(result.sourceMap['pageStyle.border.color'], { line: 3, column: color.indexOf('#Blue') + 1 });
  assert.deepEqual(result.sourceMap['pageStyle.border.width'], { line: 6, column: width.indexOf('03.') + 1 });
});

test('Border color accepts alpha and directional gradients and white fallback remains located', async () => {
  for (const [join, direction] of [['-', 'vertical'], ['|', 'horizontal'], ['/', 'diagonal-down'], ['\\','diagonal-up']]) {
    const result = read(field('Color', '#red' + join + '#blue'));
    assert.ok(result.ok);
    assert.deepEqual(result.input.pageStyle.border, {
      color: '#ff0000', strokeGradient: { kind: 'linear-gradient', from:'red', to:'blue', direction },
    });
  }
  const result = read(field('Color','none'));
  assert.ok(result.ok);
  assert.deepEqual(result.input.pageStyle.border, { color:'#ffffff' });
  assert.equal(result.diagnostics[0].path, 'pageStyle.border.color');
  assert.match(result.diagnostics[0].message, /native white fallback/);
  const transparent = await render(source(field('Color','#00880000')));
  assert.equal(transparent.document.pageBorder, undefined);
});

test('Thickness uses unsigned decimal controls with deterministic fallback and finite overflow', async () => {
  for (const [value, expected] of [['.5', 0.5], ['00', 0], ['3.', 3], ['08.2', 8.2]]) {
    const result = read(field('Thickness',value));
    assert.ok(result.ok);
    assert.deepEqual(result.input.pageStyle.border, { width: expected });
  }
  for (const value of ['-3', '+2', '2e1', '3px', '"3"']) {
    const invalid = read(field('Thickness',value));
    assert.ok(invalid.ok);
    assert.equal(invalid.input.pageStyle, undefined);
    assert.match(invalid.diagnostics[0].message, /native default fallback/);
    const result = read(field('Color','green') + '\n' + field('Thickness',value));
    assert.ok(result.ok);
    assert.deepEqual(result.input.pageStyle.border, { color: '#008000' });
  }
  const enormous = source(field('Thickness','9'.repeat(320)));
  assert.equal(parseDiagram(enormous).pageStyle.border.width, Number.MAX_VALUE);
  assert.equal((await render(enormous)).document.pageBorder, undefined);
});

test('Only the final global color participates in the conditional compatibility diagnostic', () => {
  const invalid = field('Color','#?white:black');
  const overridden = read(invalid + '\n' + field('Color','red'));
  assert.ok(overridden.ok);
  assert.equal(overridden.diagnostics.length, 0);
  const qualified = read('skinparam diagramBorderColor<<focus>> #?white:black');
  assert.ok(qualified.ok);
  assert.equal(qualified.input.pageStyle, undefined);
  assert.match(qualified.diagnostics[0].message, /Stereotype-qualified/);
  const result = compileText('!include palette.ink\nclass Order', {
    include: ({ target }) => ({ id: target, source: invalid }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(result.diagnostics[0].location, {
    file:'palette.ink', line:1, column:invalid.indexOf('#?') + 1, expansionTrace: [{ line:1, column:1 }],
  });
});

test('Malformed blocks report syntax while ordinary comment and unregistered properties stay localized', () => {
  for (const [settings, expected] of [
    ['skinparam diagramBorderThickness', /needs a value/],
    ['skinparam diagram { BorderColor blue }', /separate closing lines/],
    ['skinparam diagram {\nBorderThickness\n}', /Malformed skinparam block property/],
    ['skinparam diagram {\n BorderThickness .5', /Unclosed skinparam block/],
  ]) {
    const result = read(settings);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics.at(-1).code, 'text-syntax');
    assert.match(result.diagnostics.at(-1).message, expected);
  }
  const accepted = read("skinparam diagram {\n ' explanatory note\n unknown value\n BorderColor Blue\n}");
  assert.ok(accepted.ok);
  assert.deepEqual(accepted.input.pageStyle.border, { color:'#0000ff' });
  assert.equal(accepted.diagnostics[0].location.line, 3);
});

test('Unnamed skinparam blocks retain the final border field across declaration forms', () => {
  const result = read(
    'skinparam diagramBorderColor #?black:white\n' +
    'skinparam {\n  DiagramBorderColor DarkGreen\n  DiagramBorderThickness .5\n}\n' +
    'skinparam diagram {\n BorderThickness 0\n}',
  );
  assert.ok(result.ok);
  assert.deepEqual(result.input.pageStyle.border, { color: '#006400', width: 0 });
  assert.deepEqual(result.sourceMap['pageStyle.border.color'], { line: 3, column: 22 });
  assert.deepEqual(result.sourceMap['pageStyle.border.width'], { line: 7, column: 18 });
  assert.deepEqual(result.diagnostics, []);
});

test('A final grouped conditional border failure keeps its physical include location', () => {
  const result = compileText('!include sheet.ink\nclass Order', {
    include: ({ target }) => ({ id: target, source: 'skinparam {\n  DiagramBorderColor #?black:white\n}' }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.at(-1).code, 'text-unsupported');
  assert.deepEqual(result.diagnostics.at(-1).location, {
    file: 'sheet.ink', line: 2, column: 22, expansionTrace: [{ line: 1, column: 1 }],
  });
});

test('Qualified and invalid grouped borders preserve the independent width', () => {
  const result = read('skinparam {\n  DiagramBorderColor MissingColor\n  DiagramBorderColor<<Tag>> Blue\n  DiagramBorderThickness 3\n}');
  assert.ok(result.ok);
  assert.deepEqual(result.input.pageStyle.border, { color: '#ffffff', width: 3 });
  assert.deepEqual(result.diagnostics.map(d => [d.code, d.location.line]), [
    ['text-style-noop', 3], ['text-style-noop', 2],
  ]);
});

test('Stylesheet strokes remain independent and border settings preserve the selected compact reader', async () => {
  const settings = '<style>\ndocument { LineColor red; LineThickness 5; LineStyle 8-4; }\n</style>';
  assert.equal(parseDiagram(source(settings)).pageStyle, undefined);
  const border = settings + '\nskinparam diagram {\n BorderColor blue\n BorderThickness 2\n}';
  for (const [kind, body] of [['class','class Order'], ['activity','start\n:Reserve;\nstop'], ['sequence','Clerk -> Desk: Reserve']]) {
    const diagram = parseDiagram(source(border, body));
    assert.equal(diagram.type, kind);
    assert.deepEqual(diagram.pageStyle.border, { color:'#0000ff', width:2 });
    assert.match((await render(diagram)).svg, /data-page-border="true"/);
  }
});

test('The runnable compact Sequence source paints the declared border in both styles', async () => {
  const input = await readFile(new URL('../examples/page-border.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const result = await render(input, { renderer });
    assert.equal(result.document.pageBorder.style.width, 4.5);
    assert.match(result.svg, /stop-color="#865c47"/);
    assert.match(result.svg, /stop-color="#3b6f76"/);
    assert.match(result.svg, /Reserve equipment/);
  }
});
