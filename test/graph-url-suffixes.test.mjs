import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, renderSvg, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/class-url-suffixes.ink', import.meta.url), 'utf8');
const file = 'manifest.ink';
const compile = (source = example) => compileText(source, { sourceName: file });
const sample = (statement, body = '') => compile(statement + body);
const all = (node, kind) => Array.from(node.getElementsByTagName(kind));

for (const renderer of rendererNames) {
  test(`${renderer} preserves independent display and whole-element URLs`, async () => {
    const svg = await renderSvg(example, { renderer });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const manifest = all(doc, 'g').find(group => group.getAttribute('data-node') === 'Manifest');
    const links = all(manifest, 'a');
    assert.ok(links.length);
    const own = links.filter(link => link.getAttribute('data-hyperlink-origin') === 'owner');
    assert.ok(own.some(link => all(link, 'text').some(text => text.textContent === 'revision: Integer')));
    assert.ok(own.every(link => link.getAttribute('href') === 'https://example.org/warehouse/manifest'));
    const child = links.find(link => link.getAttribute('href') === 'https://example.org/warehouse/help');
    assert.equal(all(child, 'text')[0].textContent, 'Help');
    assert.ok(links.every(link => all(link, 'a').length === 0));
  });
}

test('binds a source URL after an ordinary name and maps its opener', () => {
  const result = sample('  class Shelf [[guide{Notes} Ignore label]]');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].label, undefined);
  assert.deepEqual(result.input.nodes[0].link, { href: 'guide', tooltip: 'Notes' });
  assert.deepEqual(result.sourceMap['nodes.0.link'], { file, line: 1, column: 15 });
});

test('admits stereotypes before, after and immediately before the owner link', () => {
  for (const declaration of ['Shelf <<Route>> [[guide]]', 'Shelf [[guide]] <<Route>>', 'Shelf<<Route>>[[guide]]']) {
    const result = sample('class ' + declaration);
    assert.ok(result.ok);
    assert.deepEqual(result.input.nodes[0].link, { href: 'guide' });
    assert.equal(result.input.nodes[0].stereotype, 'Route');
    assert.equal(result.sourceMap['nodes.0.stereotype'].column, 7 + declaration.indexOf('<<'));
  }
});

test('preserves the explicit identity in both quoted alias orders', () => {
  for (const declaration of ['"Intake desk" as Shelf', 'Shelf as "Intake desk"']) {
    const input = sample('class ' + declaration + ' [[#desk]]').input;
    assert.deepEqual([input.nodes[0].id, input.nodes[0].label, input.nodes[0].link], ['Shelf', 'Intake desk', { href: '#desk' }]);
  }
});

test('a quoted unaliased source name remains available to later URL directives', () => {
  const result = sample('class "Receiving room"[[old]]', '\nurl for "Receiving room" is [[new]]');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].label, 'Receiving room');
  assert.deepEqual(result.input.nodes[0].qualifiedName, ['Receiving room']);
  assert.deepEqual(result.input.nodes[0].link, { href: 'new' });
  assert.equal(result.sourceMap['nodes.0.link'].line, 2);
});

test('binds the link without consuming an inline or multiline member body', () => {
  for (const source of ['class Shelf [[guide]] { capacity: Integer }', 'class Shelf [[guide]] {\n capacity: Integer\n}']) {
    const result = compile(source);
    assert.ok(result.ok);
    assert.deepEqual(result.input.nodes[0].link, { href: 'guide' });
    assert.equal(result.input.nodes[0].attributes[0].name, 'capacity');
  }
});

test('keeps quoted URL braces distinct from a package body', () => {
  const result = sample('package Dock [["https://example.org/{id}"{Review}]] {\n  class Gate\n}');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].link, { href: 'https://example.org/{id}', tooltip: 'Review' });
  assert.equal(result.input.nodes[1].parent, 'Dock');
});

test('binds owner links to supported classifier kinds and named states', () => {
  for (const [syntax, kind, abstract] of [
    ['abstract class', 'class', true], ['interface', 'interface'], ['enum', 'enumeration'], ['datatype', 'datatype'],
    ['object', 'object'], ['state', 'state'],
  ]) {
    const result = sample(`${syntax} Shelf [[guide]]`);
    assert.ok(result.ok, syntax);
    assert.deepEqual([result.input.nodes[0].kind, result.input.nodes[0].abstract, result.input.nodes[0].link], [kind, abstract, { href: 'guide' }]);
  }
});

test('detects the family when a bracketed component has a declaration link', () => {
  for (const declaration of ['[Intake desk]', 'component [Intake desk]']) {
    const result = sample(declaration + ' [[guide]]');
    assert.ok(result.ok);
    assert.equal(result.input.type, 'component');
    assert.equal(result.input.nodes[0].label, 'Intake desk');
    assert.deepEqual(result.input.nodes[0].link, { href: 'guide' });
  }
});

test('links a deployment owner while retaining its qualifier and subordinate ports', () => {
  const result = sample('node "Intake" as Gate <<executionEnvironment>> [[deploy]] {\n  port p\n}');
  assert.ok(result.ok);
  assert.equal(result.input.type, 'deployment');
  assert.equal(result.input.nodes[0].id, 'Gate');
  assert.equal(result.input.nodes[0].kind, 'execution-environment');
  assert.deepEqual(result.input.nodes[0].link, { href: 'deploy' });
  assert.equal(result.input.nodes[0].ports[0].id, 'p');
});

test('links a circle interface and use case at the declaration', () => {
  const circle = sample('() "Receiving bus" as Port [[guide]]');
  const useCase = sample('(Record parcel) as Intake [[procedure]]');
  assert.ok(circle.ok && useCase.ok);
  assert.equal(circle.input.nodes[0].classifierSymbol, 'circle');
  assert.deepEqual(circle.input.nodes[0].link, { href: 'guide' });
  assert.equal(useCase.input.type, 'use-case');
  assert.deepEqual(useCase.input.nodes[0].link, { href: 'procedure' });
});

test('keeps the package-view alias as the caption for a standalone Package', () => {
  const result = sample('package "Receiving records" as Area [[guide]]');
  assert.ok(result.ok);
  assert.deepEqual([result.input.nodes[0].label, result.input.nodes[0].link], ['Area', { href: 'guide' }]);
});

test('replaces the earlier directive when the same element is declared with a URL', () => {
  const result = sample('class Shelf\nurl for Shelf is [[old{Note}]]\nclass Shelf [[new]]');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].link, { href: 'new' });
  assert.deepEqual(result.sourceMap['nodes.0.link'], { file, line: 3, column: 13 });
});

test('admits tooltip-only links and reports malformed payloads precisely', () => {
  assert.deepEqual(sample('class Shelf [[{Read here}]]').input.nodes[0].link, { tooltip: 'Read here' });
  for (const [suffix, message] of [
    ['[[]]', 'An element link needs a URL or tooltip.'],
    ['[[guide', 'Unclosed hyperlink.'],
    ['[[[guide]]]', 'Too many opening hyperlink brackets.'],
    ['[[data:text/plain,guide]]', 'This hyperlink target is not supported.'],
  ]) {
    const result = sample('class Shelf ' + suffix);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 13 });
  }
});

test('rejects repeated links and trailing unknown text at their actual columns', () => {
  for (const [suffix, message, column] of [
    ['[[guide]] [[second]]', 'A declaration has two element links.', 23],
    ['[[guide]] <<Route>> [[second]]', 'A declaration has two element links.', 33],
    ['[[guide]] trailing', 'Unexpected text "trailing".', 23],
  ]) {
    const result = sample('class Shelf ' + suffix);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.column, column);
  }
});

test('requires a quoted display name when writing an alias and rejects empty names', () => {
  for (const [statement, message, column] of [
    ['class Shelf as Arrival [[guide]]', 'This declaration needs one quoted display name.', 16],
    ['class "" [[guide]]', 'Element names cannot be empty.', 7],
  ]) {
    const result = sample(statement);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.column, column);
  }
});

test('unlinked display text and relationship caption links stay independent', () => {
  const result = sample('class "Receiving [[guide Manual]]" as Desk\nclass Ledger\nDesk --> Ledger : prepares [[flow Task]]');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].link, undefined);
  assert.equal(result.input.textFormat, 'creole');
  assert.equal(result.input.edges[0].link, undefined);
  assert.equal(result.input.edges[0].label, 'prepares [[flow Task]]');
});
