import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const file = 'style.ink';
const fixture = await readFile(new URL('../examples/source-link-options.ink', import.meta.url), 'utf8');
const compile = source => compileText(source, { sourceName: file });
const styled = source => compile(source + '\nclass Box [[guide]]');
const opts = result => { assert.ok(result.ok); return result.input.linkOptions; };

for (const renderer of rendererNames) {
  test(`${renderer} renders the authored SVG context, link color and cleared underline`, async () => {
    const svg = await renderSvg(fixture, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const anchors = Array.from(doc.getElementsByTagName('a')).filter(anchor => anchor.hasAttribute('href'));
    assert.ok(anchors.some(anchor => anchor.getAttribute('href').endsWith('/desk')));
    assert.ok(anchors.every(anchor => anchor.getAttribute('target') === 'manuals'));
    const inline = anchors.find(anchor => anchor.getAttribute('href').endsWith('/help'));
    assert.equal(inline.getElementsByTagName('text')[0].getAttribute('fill'), '#336699');
    assert.equal(inline.getElementsByTagName('path').length, 0);
    assert.deepEqual(extractDiagramMetadata(svg).model.linkOptions, { target: 'manuals', color: '#336699', underline: false });
  });
}

test('maps flat skin parameters to canonical fields and physical value locations', () => {
  const result = styled('skinparam svgLinkTarget _blank\nskinparam hyperlinkColor red\nskinparam hyperlinkUnderline false');
  assert.deepEqual(opts(result), { target: '_blank', color: '#ff0000', underline: false });
  assert.deepEqual(result.sourceMap['linkOptions.target'], { file, line: 1, column: 25 });
  assert.deepEqual(result.sourceMap['linkOptions.color'], { file, line: 2, column: 26 });
  assert.deepEqual(result.sourceMap['linkOptions.underline'], { file, line: 3, column: 30 });
});

test('reads the three global properties from an unnamed brace block', () => {
  const result = styled('skinparam {\n  SvgLinkTarget panel\n  HyperlinkColor orange\n  HyperlinkUnderline true\n}');
  assert.deepEqual(opts(result), { target: 'panel', color: '#ffa500', underline: true });
  assert.deepEqual(result.sourceMap['linkOptions.target'], { file, line: 2, column: 17 });
  assert.deepEqual(result.sourceMap['linkOptions.underline'], { file, line: 4, column: 22 });
});

test('accepts named SVG and hyperlink groups, including nested legacy blocks', () => {
  const result = styled('skinparam {\n  svg {\n    LinkTarget panel\n  }\n}\nskinparam hyperlink {\n  Color red\n  Underline 1.25\n}');
  assert.deepEqual(opts(result), { target: 'panel', color: '#ff0000', underline: 1.25 });
  assert.deepEqual(result.sourceMap['linkOptions.target'], { file, line: 3, column: 16 });
  assert.deepEqual(result.sourceMap['linkOptions.underline'], { file, line: 8, column: 13 });
});

test('normalizes case-insensitive property names, boolean and decimal widths', () => {
  for (const [value, expected] of [['TRUE', true], ['False', false], ['00', 0], ['0.125', 0.125], ['20.00', 20]]) {
    assert.deepEqual(opts(styled('SKINPARAM hYpErLiNkUnDeRlInE ' + value)), { underline: expected });
  }
});

test('keeps authored SVG target values and retains the latest assignment', () => {
  const result = styled('skinparamlocked svgLinkTarget pending\nskinparam svgLinkTarget "current desk"');
  assert.equal(opts(result).target, '"current desk"');
  assert.deepEqual(result.sourceMap['linkOptions.target'], { file, line: 2, column: 25 });
});

test('warns on a qualified browsing context and keeps the unqualified setting', () => {
  const result = styled('skinparam svgLinkTarget panel\n  skinparam svgLinkTarget<<Draft>> alternate');
  assert.equal(opts(result).target, 'panel');
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.equal(result.diagnostics[0].message, 'Stereotype-qualified svglinktarget has no native link navigation effect; use the global parameter.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column: 3 });
});

test('validates qualifier spelling but binds only unqualified hyperlink paint', () => {
  const result = styled('skinparam hyperlinkColor navy\nskinparam hyperlinkUnderline true\nskinparam hyperlinkColor<<Draft>> red\nskinparam hyperlinkUnderline<<Draft>> false');
  assert.deepEqual(opts(result), { color: '#000080', underline: true });
  assert.deepEqual(result.diagnostics, []);
});

test('reports invalid values even with a qualifier', () => {
  const result = styled('skinparam hyperlinkUnderline<<Draft>> yes');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].location.column, 39);
});

test('rejects control characters in the SVG browsing context at its value', () => {
  const result = styled('skinparam svgLinkTarget first\tsecond');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Invalid SVG browsing-context target.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 25 });
});

test('locates missing property values at their command', () => {
  for (const field of ['svgLinkTarget', 'hyperlinkColor', 'hyperlinkUnderline']) {
    const result = styled('  skinparam ' + field);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'A skinparam property needs a value; blocks need separate closing lines.');
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 3 });
  }
});

test('rejects unsupported lexical forms and underline values outside the canonical range', () => {
  for (const value of ['yes', '.5', '5.', '+1', '-1', '21']) {
    const result = styled('skinparam hyperlinkUnderline ' + value);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'This hyperlink underline value is not implemented.');
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 30 });
  }
});

test('records the native white fallback for literal and gradient source colors', () => {
  for (const [value, category] of [['"red"', 'literal'], ['no-such-color', 'gradient']]) {
    const result = styled('skinparam hyperlinkColor ' + value);
    assert.deepEqual(opts(result), { color: '#ffffff' });
    assert.equal(result.diagnostics[0].message, `This hyperlink ${category} color uses the native white fallback.`);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 26 });
  }
});

test('normalizes a conditional color and refuses an invalid branch', () => {
  assert.deepEqual(opts(styled('skinparam hyperlinkColor #?red:white')), {
    color: { kind: 'conditional-color', light: '#ff0000', dark: '#ffffff' },
  });
  const result = styled('skinparam hyperlinkColor ?red:bogus');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Invalid hyperlink color.');
  assert.equal(result.diagnostics[0].location.column, 26);
});

test('uses a gradient first stop and keeps transparent link ink', () => {
  assert.deepEqual(opts(styled('skinparam hyperlinkColor red-blue')), { color: '#ff0000' });
  assert.deepEqual(opts(styled('skinparam hyperlinkColor transparent')), { color: '#00000000' });
});

test('lowers the same defaults from Sequence source', () => {
  const result = compile('skinparam svgLinkTarget _parent\nskinparam hyperlinkColor green\nparticipant A [[guide]]\nA -> B [[event]] : transfer');
  assert.deepEqual(opts(result), { target: '_parent', color: '#008000' });
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.events[0].link, { href: 'event' });
});

test('keeps SVG link settings and existing document presentation options independent', () => {
  const result = styled('skinparam svg {\n  LinkTarget panel\n  DimensionStyle false\n}\nskinparam pathHoverColor blue');
  assert.deepEqual(opts(result), { target: 'panel' });
  assert.deepEqual(result.input.exportOptions.svg, { dimensionStyle: false, hoverColor: '#0000ff' });
});
