import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { fontFace, fontFamily, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const [regular, mono] = await Promise.all(['Kalam-Regular.ttf', 'InkstickMono-Regular.ttf']
  .map(name => readFile(new URL('../assets/fonts/' + name, import.meta.url))));
const editorial = fontExportName(fontFace(regular));
const ledger = fontExportName(fontFace(mono));
const fonts = { 'Editorial Review': fontFamily([regular]), Ledger: fontFamily([mono]) };
const settings = { fonts, sourceName: 'dispatch.ink' };
const body = '\ntitle Dispatch Title\nclass Card <<Tracked>> {\nBatchMark\nSealMark()\n}\nclass Depot <<ordinary>>';
const program = (prefix, content = body) => prefix + content;
const textFamilies = svg => Object.fromEntries(Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml')
  .getElementsByTagName('text')).map(row => [row.textContent, row.getAttribute('font-family')]));
const paint = async (prefix, renderer = 'inkstick', options = settings, content = body) =>
  textFamilies(await renderSvg(program(prefix, content), { renderer, preprocess: options }));

test('selects the captured Class font for boxed names in both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const families = await paint('skinparam classFontName "Editorial Review"', renderer);
    assert.equal(families.Card, editorial);
    assert.equal(families.Depot, editorial);
    assert.notEqual(families.BatchMark, editorial);
    assert.notEqual(families['«Tracked»'], editorial);
  }
});

test('applies ClassAttributeFontName to names, attributes and operations', async () => {
  const families = await paint('skinparam ClassAttributeFontName Ledger');
  for (const label of ['Card', 'Depot', 'BatchMark', 'SealMark()']) assert.equal(families[label], ledger);
  assert.equal(families['«Tracked»'], 'Kalam');
});

test('uses a separate captured face for stereotype captions', async () => {
  const families = await paint('skinparam ClassStereotypeFontName Ledger');
  assert.equal(families['«Tracked»'], ledger);
  assert.equal(families['«ordinary»'], ledger);
  assert.equal(families.Card, 'Kalam');
});

test('a named Class block emits the same canonical rules as flat declarations', () => {
  const flat = 'skinparam classAttributeFontName Ledger\nskinparam classStereotypeFontName "Editorial Review"';
  const block = 'skinparam class {\n AttributeFontName Ledger\n StereotypeFontName "Editorial Review"\n}';
  assert.deepEqual(parseText(program(flat), settings).styleRules, parseText(program(block), settings).styleRules);
});

test('reads separate Attribute and Stereotype nesting in a global skinparam block', async () => {
  const prefix = 'skinparam {\n class {\n Attribute {\n FontName Ledger\n }\n Stereotype {\n FontName "Editorial Review"\n }\n }\n}';
  const families = await paint(prefix);
  assert.equal(families.BatchMark, ledger);
  assert.equal(families['«Tracked»'], editorial);
});

test('reads Class font properties inside an unnamed skinparam block', async () => {
  const families = await paint('skinparam {\n ClassFontName Ledger\n ClassStereotypeFontName "Editorial Review"\n}');
  assert.equal(families.Card, ledger);
  assert.equal(families['«ordinary»'], editorial);
});

test('compares legacy stereotype qualifiers case-insensitively', async () => {
  const prefix = 'skinparam classFontName<<tracked>> Ledger\nskinparam classFontName "Editorial Review"';
  const families = await paint(prefix);
  assert.equal(families.Card, ledger);
  assert.equal(families.Depot, editorial);
  const selector = parseText(program(prefix), settings).styleRules[0].selector;
  assert.equal(selector.notation, 'classifier-box');
  assert.equal(selector.stereotypeCase, 'insensitive');
});

test('uses the outer block stereotype for nested properties', async () => {
  const prefix = 'skinparam class<<tRACKED>> {\n Attribute<<ordinary>> {\n FontName Ledger\n }\n}';
  const families = await paint(prefix);
  assert.equal(families.Card, ledger);
  assert.equal(families.BatchMark, ledger);
  assert.equal(families.Depot, 'Kalam');
});

test('preserves the order of global and Class font declarations by role', async () => {
  const common = 'skinparam defaultFontName Ledger';
  const own = 'skinparam classFontName "Editorial Review"';
  const early = await paint(common + '\n' + own);
  const late = await paint(own + '\n' + common);
  assert.equal(early.Card, editorial);
  assert.equal(late.Card, ledger);
  for (const label of ['BatchMark', '«Tracked»', 'Dispatch Title']) {
    assert.equal(early[label], ledger);
    assert.equal(late[label], ledger);
  }
});

test('accepts the flat locked legacy spelling in declaration order', async () => {
  const families = await paint('skinparamlocked defaultFontName Ledger\nskinparamlocked classFontName "Editorial Review"\nskinparam classFontName Monospaced');
  assert.equal(families.Card, 'Inkstick Mono');
  assert.equal(families['«Tracked»'], ledger);
});

test('continues to apply a qualified DefaultFontName globally', async () => {
  const families = await paint('skinparam defaultFontName<<tracked>> Ledger');
  assert.equal(families.Card, ledger);
  assert.equal(families.Depot, ledger);
  assert.equal(families['Dispatch Title'], ledger);
});

test('matches an authored multiword captured family case-insensitively', async () => {
  const families = await paint('skinparam classFontName "editorial review"');
  assert.equal(families.Card, editorial);
  const result = validate(program('skinparam classFontName Editorial Review'), settings);
  assert.equal(result.ok, true);
  assert.equal(result.diagram.styleRules[0].style.text.font, 'Editorial Review');
});

test('prefers an explicitly captured family over a bundled shorthand', async () => {
  const families = await paint('skinparam classFontName Monospaced', 'inkstick', { fonts: { Monospaced: fonts.Ledger } });
  assert.equal(families.Card, ledger);
});

test('keeps an unavailable face as one portable alias with one located warning', () => {
  const result = validate(program('skinparam classAttributeFontName Team Report'), settings);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.fontAliases, { 'Team Report': 'diagram' });
  assert.deepEqual(result.diagnostics.map(({ code, path, location }) => [code, path, location]), [
    ['font-fallback', '$', { file: 'dispatch.ink', line: 1, column: 1 }],
  ]);
});

test('retains the physical included module location of a nested captured-family fallback', () => {
  const result = validate(program('!include typography.ink'), { ...settings, include: () => ({
    id: 'typography.ink', source: 'skinparam class {\n  FontName Unavailable\n}',
  }) });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.find(({ code }) => code === 'font-fallback').location,
    { file: 'typography.ink', line: 2, column: 3, expansionTrace: [{ file: 'dispatch.ink', line: 1, column: 1 }] });
});

test('applies captured inline font spans after the surrounding Class rule', async () => {
  const families = await paint('skinparam classFontName "Editorial Review"', 'inkstick', settings,
    '\nclass "<font:Ledger>ArrivalMark</font>" as Card');
  assert.equal(families.ArrivalMark, ledger);
});

test('distinguishes rectangular interface names from compact interface captions', async () => {
  const families = await paint('skinparam classFontName Ledger', 'inkstick', settings,
    '\nclass Card\ninterface Registry\n() "CompactMark" as I\nCard ..|> Registry');
  assert.equal(families.Registry, ledger);
  assert.equal(families.CompactMark, 'Kalam');
});

test('retains ClassAttribute owner rules for qualifiers on the canonical model', async () => {
  const model = parseText(program('skinparam classAttributeFontName<<tracked>> Ledger', '\nclass Card <<Tracked>>\nclass Depot\nCard -- Depot'), settings);
  model.edges[0].sourceQualifierLabel = 'SourceMark';
  model.edges[0].targetQualifierLabel = 'TargetMark';
  const families = textFamilies(await renderSvg(model));
  assert.equal(families.SourceMark, ledger);
  assert.equal(families.TargetMark, 'Kalam');
});

test('reports malformed Class font values at their physical source positions', () => {
  const cases = [['skinparam classFontName', 1, 1], ['skinparam classFontName ""', 1, 1],
    ['skinparam classFontName <<tracked>> Ledger', 1, 1], ['skinparam class {\n  FontName\n}', 2, 3]];
  for (const [prefix, line, column] of cases) {
    const result = validate(program(prefix), settings);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { file: 'dispatch.ink', line, column });
  }
});

test('distinguishes unsupported font resource names and registry budgets from malformed syntax', () => {
  for (const name of ['__proto__', 'X'.repeat(201)]) {
    const result = validate(program('skinparam classFontName ' + name), settings);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-unsupported');
  }
  const overflow = Array.from({ length: 65 }, (_, index) => 'skinparam classFontName Family' + index).join('\n');
  const result = validate(program(overflow), settings);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.at(-1).code, 'text-unsupported');
});
