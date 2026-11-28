import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { fontFace, fontFamily, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const registered = fontExportName(fontFace(bytes));
const fonts = { Editorial: fontFamily([bytes]) };
const preprocess = { fonts, sourceName: 'handoff.ink' };
const links = '\nclass Release\nclass Receipt\nRelease [BatchMark] "IssuerMark" --> "ArchiveMark" Receipt : HandoffMark';
const components = '\ncomponent Release\ncomponent Receipt\nRelease --> Receipt : HandoffMark';
const useCases = '\nactor Reader\nusecase Receipt\nReader --> Receipt : HandoffMark';
const states = '\nstate Ready\nstate Done\nReady --> Done : HandoffMark';
const css = block => '<style>\n' + block + '\n</style>';
const families = svg => Object.fromEntries(Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml')
  .getElementsByTagName('text')).map(row => [row.textContent, row.getAttribute('font-family')]));
const paint = async (prefix, source = links, renderer = 'inkstick') =>
  families(await renderSvg(prefix + source, { preprocess, renderer }));

test('selects a captured Arrow font for central and end captions in both styles', async () => {
  for (const renderer of rendererNames) {
    const rows = await paint('skinparam ArrowFontName Editorial', links, renderer);
    for (const label of ['HandoffMark', 'IssuerMark', 'ArchiveMark']) assert.equal(rows[label], registered);
    assert.notEqual(rows.BatchMark, registered);
    assert.notEqual(rows.Release, registered);
  }
});

test('reads FontName in a named Arrow block', async () => {
  const rows = await paint('skinparam arrow {\n  FontName Editorial\n}');
  assert.equal(rows.HandoffMark, registered);
});

test('reads the same Arrow property inside an unnamed skinparam block', async () => {
  const rows = await paint('skinparam {\n  ArrowFontName Monospaced\n}');
  assert.equal(rows.HandoffMark, 'Inkstick Mono');
});

test('retains legacy and CSS font precedence for adjacent captions', async () => {
  const skin = 'skinparam ArrowFontName Editorial';
  const style = css('arrow { FontName Monospaced }');
  assert.equal((await paint(skin + '\n' + style)).HandoffMark, 'Inkstick Mono');
  assert.equal((await paint(style + '\n' + skin)).HandoffMark, registered);
});

test('passes standard default fonts to graph arrows and preserves source order', async () => {
  const own = 'skinparam ArrowFontName Monospaced';
  const inherited = 'skinparam defaultFontName Editorial';
  assert.equal((await paint(own + '\n' + inherited)).HandoffMark, registered);
  assert.equal((await paint(inherited + '\n' + own)).HandoffMark, 'Inkstick Mono');
  assert.equal((await paint(inherited)).BatchMark, registered);
});

test('limits StateArrowFontName to State transitions', async () => {
  const declaration = 'skinparam stateArrowFontName Monospaced';
  assert.equal((await paint(declaration, states)).HandoffMark, 'Inkstick Mono');
  assert.equal((await paint(declaration)).HandoffMark, 'Kalam');
});

test('reads ArrowFontName inside a State skin block', async () => {
  const rows = await paint('skinparam state {\n  ArrowFontName Editorial\n}', states);
  assert.equal(rows.HandoffMark, registered);
});

test('preserves ComponentStyle when a Component block also declares ArrowFontName', async () => {
  const source = 'skinparam component {\n  Style uml1\n  ArrowFontName Editorial\n}';
  const model = parseText(source + components, preprocess);
  assert.equal(model.nodes[0].style.componentStyle, 'uml1');
  assert.equal((await paint(source, components)).HandoffMark, registered);
  assert.equal((await paint(source)).HandoffMark, 'Kalam');
});

test('reads the nested Use Case alias in its own graph scope', async () => {
  const source = 'skinparam usecase {\n  ArrowFontName Editorial\n}';
  assert.equal((await paint(source, useCases)).HandoffMark, registered);
  assert.equal((await paint(source)).HandoffMark, 'Kalam');
});

test('preserves the no-effect result of flat prefixed Arrow aliases', async () => {
  const cases = [['class', links], ['component', components], ['usecase', useCases], ['actor', useCases]];
  for (const [role, source] of cases) {
    const prefix = `skinparam ${role}ArrowFontName Portable Font`;
    const result = validate(prefix + source, preprocess);
    assert.equal(result.ok, true);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagram.fontAliases, undefined);
    assert.equal((await paint(prefix, source)).HandoffMark, 'Kalam');
  }
});

test('keeps the Class block Arrow spelling inactive', () => {
  const result = validate('skinparam class {\n ArrowFontName Editorial\n}' + links, preprocess);
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('uses a scoped CSS arrow font in the selected diagram family', async () => {
  const prefix = css('classDiagram { arrow { FontName Editorial } }');
  assert.equal((await paint(prefix)).HandoffMark, registered);
  assert.equal((await paint(prefix, components)).HandoffMark, 'Kalam');
});

test('uses a CSS root font for all ordinary graph caption consumers', async () => {
  const rows = await paint(css('root { FontName Editorial }'));
  for (const label of ['HandoffMark', 'IssuerMark', 'ArchiveMark', 'BatchMark', 'Release']) assert.equal(rows[label], registered);
});

test('locates an unbound Arrow font declaration and emits its portable fallback', () => {
  const result = validate('skinparam ArrowFontName "System Book"' + links, preprocess);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.fontAliases, { 'System Book': 'diagram' });
  assert.deepEqual(result.diagnostics[0].location, { file: 'handoff.ink', line: 1, column: 1 });
});

test('reports a nested missing Component face at its physical source row', () => {
  const result = validate('!include component-style.ink' + components, { ...preprocess, include: () => ({
    id: 'component-style.ink', source: 'skinparam component {\n  ArrowFontName Local Book\n}',
  }) });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.fontAliases, { 'Local Book': 'diagram' });
  const location = result.diagnostics[0].location;
  assert.equal(location.file, 'component-style.ink');
  assert.equal(location.column, 3);
  assert.equal(location.line, 2);
});

test('reports malformed arrow family values as source syntax errors', () => {
  for (const prefix of ['skinparam ArrowFontName', 'skinparam ArrowFontName ""', 'skinparam arrow {\n  FontName\n}']) {
    const result = validate(prefix + links, preprocess);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
  }
});

test('keeps relationship kind and direction independent of the selected face', () => {
  const model = parseText('skinparam ArrowFontName Mono\nclass Release\nclass Receipt\nRelease [Bay] <-- Receipt : HandoffMark');
  const edge = model.edges[0];
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.targetQualifierLabel, edge.layout.direction],
    ['Receipt', 'Release', 'directed-association', 'Bay', 'up']);
});

test('runs the shipped source Arrow font example with portable captured text', async () => {
  const source = await readFile(new URL('../examples/registered-font-relationship.ink', import.meta.url), 'utf8');
  const rows = families(await renderSvg(source, { preprocess }));
  for (const label of ['signs receipt', 'issuer', 'signed copy']) assert.equal(rows[label], registered);
  assert.equal(rows['batch code'], 'Kalam');
});
