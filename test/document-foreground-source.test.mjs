import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = value => `<style>\n${value}\n</style>\n`;
const title = value => css(`title { FontColor ${value}; }`) + 'title Review';
const foreground = input => parseDiagram(input).styleRules[0].style.text.color;
const conditional = (light, dark) => ({ kind: 'conditional-color', light, dark });
const paints = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'))
  .map(node => [node.textContent, node.getAttribute('fill')]);

test('Literal source foreground colors lower to their exact canonical hexadecimal values', () => {
  for (const [value, color] of [['DarkBlue', '#00008b'], ['#aAbBcC', '#aAbBcC'], ['196079', '#196079'], ['none', '#00000000'], ['##blue', '#0000ff']]) {
    assert.equal(foreground(title(value)), color);
  }
});

test('Automatic colors accept named and hexadecimal branches and compile independently of paint', async () => {
  const input = css('title { BackgroundColor black; FontColor #?123456:#eeeeff; }') + 'title Review';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules[1].style.text.color, conditional('#123456', '#eeeeff'));
  assert.equal(model.styleRules[0].selector.target, 'title-frame');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.deepEqual(paints(view), [['Review', '#eeeeff']]);
    assert.equal(view.svg, (await render(model, { renderer })).svg);
  }
});

test('Conditional source quoting and an optional leading hash preserve the two meaningful branches', () => {
  for (const value of ['?navy:ivory', '"#?navy:ivory:"', '#?navy:ivory:red']) {
    assert.deepEqual(foreground(title(value)), conditional('#000080', '#fffff0'));
  }
});

test('Incomplete and invalid tails produce the native white fallback with a source warning', () => {
  for (const value of ['#?red', '#?black:white:nosuchcolor', '#?black:white:red:green', 'nosuchcolor']) {
    const result = compileText(title(value));
    assert.ok(result.ok);
    assert.equal(result.input.styleRules[0].style.text.color, '#ffffff');
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
    assert.match(result.diagnostics[0].message, /white fallback/);
  }
});

test('Consumed invalid branches and unquoted trailing colons report actionable syntax errors', () => {
  for (const value of ['#?missing:white', '#?black:white:', '#?black::white']) {
    const result = validate(title(value));
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].location.line, 2);
    assert.match(result.diagnostics[0].hint, /#\?LIGHT:DARK/);
  }
});

test('Foreground gradients paint their first stop and reject named transparent stops', () => {
  for (const separator of ['|', '-', '/', '\\']) assert.equal(foreground(title(`red${separator}blue`)), '#ff0000');
  const fallback = compileText(title('red/transparent'));
  assert.ok(fallback.ok);
  assert.equal(fallback.input.styleRules[0].style.text.color, '#ffffff');
  assert.match(fallback.diagnostics[0].message, /gradient FontColor/);
});

test('Imported foreground properties retain the physical value origin', () => {
  const result = compileText('!include colors.ink\ntitle Review', {
    sourceName: 'check.ink', include: createMemoryIncludeResolver({ 'colors.ink': css('  title { FontColor #?navy:ivory; }') }),
  });
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.color'], {
    file: 'colors.ink', line: 2, column: 21, expansionTrace: [{ file: 'check.ink', line: 1, column: 1 }],
  });
});

test('The runnable example shares one contrast value across light and dark annotations', async () => {
  const text = await readFile(new URL('../examples/document-foreground-source.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(text, { renderer });
    assert.ok(paints(view).some(([caption, paint]) => caption === 'Container inspection' && paint === '#000080'));
    assert.ok(paints(view).some(([caption, paint]) => caption === 'Check each seal before transfer.' && paint === '#fffff0'));
  }
});
