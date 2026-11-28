import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const name = 'receiving.ink';
const compile = source => compileText(source, { sourceName: name });
const source = await readFile(new URL('../examples/class-url-directives.ink', import.meta.url), 'utf8');
const absolute = 'https://example.org/warehouse/manifest';
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const tags = (node, kind) => Array.from(node.getElementsByTagName(kind));

for (const renderer of rendererNames) {
  test(`${renderer} applies compact diagram URLs to the authored Class owners`, async () => {
    const result = compile(source);
    assert.ok(result.ok);
    const doc = xml(await renderSvg(result.input, { renderer }));
    const group = id => tags(doc, 'g').find(group => group.getAttribute('data-node') === id);
    const manifest = tags(group('Manifest'), 'a');
    assert.ok(manifest.length && manifest.every(anchor => anchor.getAttribute('href') === absolute));
    assert.ok(manifest.every(anchor => tags(anchor, 'title')[0].textContent === 'Open manifest'));
    const desk = tags(group('Desk'), 'a');
    assert.ok(desk.length && desk.every(anchor => !anchor.hasAttribute('href')));
    assert.ok(desk.every(anchor => tags(anchor, 'title')[0].textContent === 'Ask for the receiving roster'));
  });

  test(`${renderer} ships the compact source links in its drawing metadata`, async () => {
    const { model } = extractDiagramMetadata(await renderSvg(source, { renderer, metadata: true }));
    assert.deepEqual(model.nodes.map(node => [node.id, node.link]), [
      ['Desk', { tooltip: 'Ask for the receiving roster' }],
      ['Manifest', { href: absolute, tooltip: 'Open manifest' }],
    ]);
    assert.deepEqual([model.edges[0].from, model.edges[0].to], ['Desk', 'Manifest']);
  });
}

test('the last directive replaces both the complete link value and its source origin', () => {
  const result = compile('class Receipt\nurl of Receipt is [[old{Old tooltip}]]\n  url for Receipt is [[new]]');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].link, { href: 'new' });
  assert.deepEqual(result.sourceMap['nodes.0.link'], { file: name, line: 3, column: 22 });
});

test('resolves a name after a relationship mentions it and keeps the id on later declaration', () => {
  const result = compile('class Desk\nDesk --> Receipt\nurl for Receipt is [[guide]]\nclass Receipt');
  assert.ok(result.ok);
  const receipt = result.input.nodes.find(node => node.id === 'Receipt');
  assert.deepEqual(receipt.link, { href: 'guide' });
  assert.equal(result.input.edges[0].to, 'Receipt');
});

test('recognizes a quoted alias and ignores the presentation label in the link clause', () => {
  const result = compile('class "Receiving room" as Desk\nurl for "Desk" is [[guide{Hint} Ignored]]');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].link, { href: 'guide', tooltip: 'Hint' });
  assert.equal(result.input.nodes[0].label, 'Receiving room');
});

test('resolves a quoted component source identity independently of its generated model ID', () => {
  const result = compile('component [Receiving room]\nurl of "Receiving room" is [[#receiving]]');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].label, 'Receiving room');
  assert.notEqual(result.input.nodes[0].id, 'Receiving room');
  assert.deepEqual(result.input.nodes[0].link, { href: '#receiving' });
});

test('distinguishes a quoted display caption from an explicit source alias', () => {
  const result = compile('class "Receiving room" as Desk\nurl for "Receiving room" is [[guide]]');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A URL directive needs an earlier element or port declaration or reference.');
  assert.deepEqual(result.diagnostics[0].location, { file: name, line: 2, column: 9 });
});

test('tracks physical whitespace in a URL directive nested in a package', () => {
  const result = compile('package Intake {\n  class Receipt\n  url  of   Receipt  is [[guide]]\n}');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[1].parent, 'Intake');
  assert.deepEqual(result.sourceMap['nodes.1.link'], { file: name, line: 3, column: 25 });
});

test('preserves url as a graph identifier and as a member subject', () => {
  const result = compile('class Receipt\nurl : received\nurl --> Receipt\nurl for url is [[guide]]');
  assert.ok(result.ok);
  const record = result.input.nodes.find(node => node.id === 'url');
  assert.deepEqual(record.link, { href: 'guide' });
  assert.equal(result.input.edges[0].from, 'url');
  assert.equal(record.attributes[0].name, 'received');
});

test('keeps a command-shaped row in an open Class body as member data', () => {
  const result = compile('class Receipt {\n  url of Receipt is [[guide]]\n}');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].link, undefined);
  assert.deepEqual(result.input.nodes[0].attributes, ['url of Receipt is [[guide]]']);
});

test('requires source-order identity and points to the unresolved target', () => {
  const result = compile('url of Receipt is [[guide]]\nclass Receipt');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.equal(result.diagnostics[0].message, 'A URL directive needs an earlier element or port declaration or reference.');
  assert.deepEqual(result.diagnostics[0].location, { file: name, line: 1, column: 8 });
});

test('reports invalid hyperlink clauses where their malformed token begins', () => {
  for (const [spelling, message, column] of [
    ['url Receipt [[guide]]', 'Malformed URL directive.', 1],
    ['url of Receipt [[guide]]', 'Expected is before the hyperlink.', 16],
    ['url of Receipt is [[]]', 'An element link needs a URL or tooltip.', 19],
    ['url of Receipt is [[missing', 'Unclosed hyperlink.', 19],
    ['url of Receipt is [[guide]] extra', 'Unexpected text "extra".', 29],
  ]) {
    const result = compile('class Receipt\n' + spelling);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file: name, line: 2, column });
  }
});

test('retains the unsupported whole-endpoint URL diagnostic', () => {
  const result = compile('component [Receipt]\nurl of [Receipt] is [[guide]]');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].message, 'Whole-endpoint URL directives need an element identity.');
  assert.deepEqual(result.diagnostics[0].location, { file: name, line: 2, column: 8 });
});

test('updates a graph owner without changing its port source directive warning or endpoint', () => {
  const result = compile('component Dock {\n  port input\n}\ncomponent Desk\nDesk --> input\nurl of input is [[ignored]]\nurl of Dock is [[guide]]');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].link, { href: 'guide' });
  assert.equal(result.input.nodes[0].ports[0].link, undefined);
  assert.equal(result.input.edges[0].to, 'Dock.input');
  assert.equal(result.diagnostics[0].code, 'text-notation-noop');
  assert.equal(result.diagnostics[0].location.line, 6);
});
