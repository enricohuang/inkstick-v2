import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { fontFace, fontFamily, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const bytes = await readFile(new URL('../assets/fonts/Kalam-Regular.ttf', import.meta.url));
const captured = fontExportName(fontFace(bytes));
const fonts = { Editorial: fontFamily([bytes]) };
const preprocess = { fonts, sourceName: 'style.ink' };
const body = '\ntitle SheetMark\nlegend LegendMark\nclass Bay <<First>><<Second>> {\nFieldMark\n}\nclass Vault <<Other>>\nBay [KeyMark] -- Vault';
const instances = '\nobject Bay <<First>> {\nFieldMark\n}\nobject Vault\nBay [KeyMark] -- Vault';
const css = block => '<style>\n' + block + '\n</style>';
const textFamilies = svg => Object.fromEntries(Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml')
  .getElementsByTagName('text')).map(row => [row.textContent, row.getAttribute('font-family')]));
const paint = async (block, source = body, renderer = 'inkstick') =>
  textFamilies(await renderSvg(css(block) + source, { renderer, preprocess }));

test('a CSS root font reaches the class name, compartments, qualifier and sheet captions', async () => {
  const families = await paint('root { FontName Editorial }');
  for (const label of ['Bay', 'Vault', 'FieldMark', 'KeyMark', 'SheetMark', 'LegendMark']) assert.equal(families[label], captured);
  assert.equal(families['«First»'], 'Kalam');
});

test('an element font supplies body text defaults while retaining metadata faces', async () => {
  const families = await paint('element { FontName Editorial }');
  for (const label of ['Bay', 'FieldMark', 'KeyMark']) assert.equal(families[label], captured);
  assert.equal(families.SheetMark, 'Kalam');
});

test('a class font reaches boxed names and members in both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const families = await paint('class { FontName Editorial }', body, renderer);
    for (const label of ['Bay', 'Vault', 'FieldMark', 'KeyMark']) assert.equal(families[label], captured);
    assert.notEqual(families['«First»'], captured);
  }
});

test('a class font has a separate qualifier consumer on Object links', async () => {
  const families = await paint('class { FontName Editorial }', instances);
  assert.equal(families.KeyMark, captured);
  assert.equal(families.Bay, 'Kalam');
});

test('an object font reaches object names and slots', async () => {
  const families = await paint('object { FontName Editorial }', instances);
  for (const label of ['Bay', 'Vault', 'FieldMark']) assert.equal(families[label], captured);
  assert.equal(families.KeyMark, 'Kalam');
  assert.equal(families['«First»'], 'Kalam');
});

test('a diagram family font supplies that family and its legend', async () => {
  const families = await paint('classDiagram { FontName Editorial }');
  for (const label of ['Bay', 'FieldMark', 'KeyMark', 'LegendMark']) assert.equal(families[label], captured);
  assert.equal(families.SheetMark, 'Kalam');
});

test('a root nested inside the matching family reaches the same captions', async () => {
  const ordinary = await paint('classDiagram { FontName Monospaced }');
  const nested = await paint('classDiagram { root { FontName Monospaced } }');
  assert.deepEqual(ordinary, nested);
});

test('scopes a nested class font to its named family', async () => {
  const active = await paint('root { classDiagram { class { FontName Monospaced } } }');
  const inactive = await paint('sequenceDiagram { class { FontName Monospaced } }');
  assert.equal(active.Bay, 'Inkstick Mono');
  assert.equal(inactive.Bay, 'Kalam');
  assert.equal(inactive.KeyMark, 'Kalam');
});

test('a root stereotype selector applies to the matching owner', async () => {
  const families = await paint('root { .First { FontName Editorial } }');
  assert.equal(families.Bay, captured);
  assert.equal(families.KeyMark, captured);
  assert.equal(families.Vault, 'Kalam');
  assert.equal(families.SheetMark, 'Kalam');
});

test('a nested class selector matches the stereotype name case-insensitively', async () => {
  const block = 'class { .first { FontName Monospaced } }';
  const families = await paint(block);
  assert.equal(families.Bay, 'Inkstick Mono');
  assert.equal(families.Vault, 'Kalam');
  const model = parseText(css(block) + body, preprocess);
  assert.ok(model.styleRules.every(rule => rule.selector.stereotypeCase === 'insensitive'));
});

test('the earlier displayed stereotype wins a tie regardless of declaration order', async () => {
  for (const selectors of [
    '.First { FontName Editorial } .Second { FontName Monospaced }',
    '.Second { FontName Monospaced } .First { FontName Editorial }',
  ]) {
    const families = await paint(`class { ${selectors} }`);
    for (const label of ['Bay', 'FieldMark', 'KeyMark']) assert.equal(families[label], captured);
  }
});

test('equal selectors for the same stereotype retain CSS declaration order', async () => {
  const families = await paint('class { .First { FontName Editorial } .First { FontName Monospaced } }');
  assert.equal(families.Bay, 'Inkstick Mono');
});

test('ordinary class typography preserves the order of skinparam and CSS', async () => {
  const style = css('class { FontName Editorial }');
  const skin = 'skinparam classFontName Monospaced';
  const render = async source => textFamilies(await renderSvg(source + body, { preprocess })).Bay;
  assert.equal(await render(skin + '\n' + style), captured);
  assert.equal(await render(style + '\n' + skin), 'Inkstick Mono');
});

test('reports inactive legacy role names in CSS as located no-effect controls', async () => {
  for (const role of ['classAttribute', 'classStereotype', 'qualifier']) {
    const result = validate(css(`${role} { FontName Editorial }`) + body, preprocess);
    assert.equal(result.ok, true);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
    assert.equal(result.diagram.styleRules, undefined);
  }
});

test('locates malformed space-separated selectors at the opening selector', () => {
  const result = validate(css('class .First { FontName Editorial }') + body, preprocess);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(result.diagnostics[0].location, { file: 'style.ink', line: 2, column: 1 });
});

test('retains a module location and one alias for an unbound class stylesheet face', () => {
  const result = validate('!include fonts.ink' + body, {
    ...preprocess, include: () => ({ id: 'fonts.ink', source: css('class { FontName Shared Review }') }),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.fontAliases, { 'Shared Review': 'diagram' });
  const [warning] = result.diagnostics;
  assert.equal(warning.code, 'font-fallback');
  assert.equal(warning.location.file, 'fonts.ink');
  assert.equal(warning.location.line, 2);
  assert.equal(warning.location.column, 8);
});

test('detects an empty CSS font value at the declaration', () => {
  const result = validate(css('class { FontName "" }') + body, preprocess);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(result.diagnostics[0].location, { file: 'style.ink', line: 2, column: 8 });
});

test('the runnable styled classifier source retains the same captured role in both styles', async () => {
  const source = await readFile(new URL('../examples/registered-font-classifier-style.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const families = textFamilies(await renderSvg(source, { renderer, preprocess }));
    for (const label of ['Dispatch card', 'batch: String', 'batch code']) assert.equal(families[label], captured);
    assert.notEqual(families.Seal, captured);
  }
});
