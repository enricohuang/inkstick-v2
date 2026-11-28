import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/relationship-url-suffixes.ink', import.meta.url), 'utf8');
const file = 'routes.ink';
const compile = source => compileText(source, { sourceName: file });
const relationship = statement => compile('class Rack\nclass Box\n' + statement);
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));

for (const renderer of rendererNames) {
  test(`${renderer} renders distinct owner and inline relationship destinations`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const links = all(doc, 'a');
    const owner = links.filter(link => link.getAttribute('data-hyperlink-origin') === 'owner');
    assert.ok(owner.some(anchor => all(anchor, 'path').length));
    assert.ok(owner.every(anchor => anchor.getAttribute('href') === 'https://example.org/warehouse/retention'));
    const inline = links.find(link => link.getAttribute('href') === 'https://example.org/warehouse/help');
    assert.equal(all(inline, 'text')[0].textContent, 'Guide');
    assert.ok(links.every(anchor => !all(anchor, 'a').length));
    const { model } = extractDiagramMetadata(svg);
    assert.equal(model.edges[0].link.tooltip, 'Retention policy');
    assert.deepEqual([model.edges[0].from, model.edges[0].to, model.edges[0].sourceRole, model.edges[0].targetRole],
      ['Ledger', 'Scan', 'entry', 'records']);
  });
}

test('sets a whole-relationship link and maps both the link and following caption', () => {
  const result = relationship('Rack --> Box [[tracking{Guide}]] : contains');
  assert.ok(result.ok);
  assert.deepEqual(result.input.edges[0].link, { href: 'tracking', tooltip: 'Guide' });
  assert.equal(result.input.edges[0].label, 'contains');
  assert.deepEqual(result.sourceMap['edges.0.link'], { file, line: 3, column: 14 });
  assert.deepEqual(result.sourceMap['edges.0.label'], { file, line: 3, column: 36 });
  assert.deepEqual(result.diagnostics, []);
});

test('accepts adjacent URL and caption delimiters', () => {
  const result = relationship('Rack --> Box[[tracking]]: contains');
  assert.ok(result.ok);
  assert.deepEqual(result.input.edges[0].link, { href: 'tracking' });
  assert.equal(result.sourceMap['edges.0.link'].column, 13);
  assert.equal(result.input.edges[0].label, 'contains');
});

test('supports an unlabelled linked route and a tooltip-only route', () => {
  for (const [spelling, link] of [['[[tracking]]', { href: 'tracking' }], ['[[{Dispatch review}]]', { tooltip: 'Dispatch review' }]]) {
    const result = relationship('Rack --> Box ' + spelling);
    assert.ok(result.ok);
    assert.deepEqual(result.input.edges[0].link, link);
    assert.equal(result.input.edges[0].label, undefined);
  }
});

test('keeps authored relationship arrow direction with a separate URL', () => {
  const result = relationship('Rack <-- Box [[tracking]] : counted');
  assert.ok(result.ok);
  const { from, to, kind, link } = result.input.edges[0];
  assert.deepEqual([from, to, kind, link], ['Box', 'Rack', 'directed-association', { href: 'tracking' }]);
});

test('retains quoted roles and qualified association ends with a URL suffix', () => {
  const roles = relationship('Rack "one" o-- "many" Box [[tracking]] : references');
  const qualified = relationship('Rack [name] --> [route] Box [[tracking]] : attached');
  assert.ok(roles.ok && qualified.ok);
  assert.deepEqual([roles.input.edges[0].sourceRole, roles.input.edges[0].targetRole], ['one', 'many']);
  assert.deepEqual([qualified.input.edges[0].sourceQualifierLabel, qualified.input.edges[0].targetQualifierLabel], ['name', 'route']);
  assert.deepEqual(qualified.input.edges[0].link, { href: 'tracking' });
});

test('keeps the relationship reading-direction symbol independent of navigation', () => {
  const result = relationship('Rack --> Box [[tracking]] : contains <');
  assert.ok(result.ok);
  assert.deepEqual([result.input.edges[0].label, result.input.edges[0].labelDirection], ['contains', 'source']);
  assert.equal(result.input.edges[0].link.href, 'tracking');
});

test('untangles rich caption URLs and a separate relationship URL', () => {
  const linked = relationship('Rack --> Box [[tracking]] : [[detail Read]]');
  const inline = relationship('Rack --> Box : [[detail Read]]');
  assert.ok(linked.ok && inline.ok);
  assert.equal(linked.input.textFormat, 'creole');
  assert.equal(linked.input.edges[0].label, inline.input.edges[0].label);
  assert.equal(linked.input.edges[0].link.href, 'tracking');
  assert.equal(inline.input.edges[0].link, undefined);
});

test('keeps whole-relationship display words outside the canonical destination', () => {
  const result = relationship('Rack --> Box [["https://example.org/{tracking}"{Guide} Ignore]] : contains');
  assert.ok(result.ok);
  assert.deepEqual(result.input.edges[0].link, { href: 'https://example.org/{tracking}', tooltip: 'Guide' });
  assert.equal(result.input.edges[0].label, 'contains');
});

test('reports an invalid payload at the opening brackets', () => {
  for (const [suffix, message, code] of [
    ['[[]]', 'An element link needs a URL or tooltip.', 'text-syntax'],
    ['[[tracking', 'Unclosed hyperlink.', 'text-syntax'],
    ['[[[tracking]]]', 'Too many opening hyperlink brackets.', 'text-syntax'],
    ['[[data:text/plain,guide]]', 'This hyperlink target is not supported.', 'text-unsupported'],
  ]) {
    const result = relationship('Rack --> Box ' + suffix);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].code, code);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 14 });
  }
});

test('diagnoses a repeated URL or trailing option as a malformed relationship decoration', () => {
  for (const tail of ['[[second]] : caption', 'other']) {
    const result = relationship('Rack --> Box [[tracking]] ' + tail);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Malformed relationship decoration.');
    assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 6 });
  }
});

test('preserves whole-relationship links in Object source without extension warnings', () => {
  const result = compile('object Rack\nobject Box\nRack --> Box [[tracking]] : contains');
  assert.ok(result.ok);
  assert.equal(result.input.type, 'object');
  assert.deepEqual(result.input.edges[0].link, { href: 'tracking' });
  assert.deepEqual(result.diagnostics, []);
});

test('binds a route link in Component source and emits its physical extension warning', () => {
  const result = compile('component [Wrapper] as A\n[Package] as B\nA --> B [[tracking]] : ships');
  assert.ok(result.ok);
  assert.equal(result.input.edges[0].kind, 'dependency');
  assert.deepEqual(result.input.edges[0].link, { href: 'tracking' });
  assert.equal(result.diagnostics[0].code, 'text-relationship-link-extension');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 9 });
});

test('retains an owned port endpoint on a linked structural route', () => {
  const result = compile('component Gate {\n port p\n}\ncomponent Desk\nDesk --> p [[tracking]] : ships');
  assert.ok(result.ok);
  assert.equal(result.input.edges[0].to, 'Gate.p');
  assert.equal(result.input.edges[0].link.href, 'tracking');
  assert.equal(result.sourceMap['edges.0.link'].column, 12);
});

test('preserves a linked State transition trigger, guard and effect', () => {
  const result = compile('state Open\nstate Closed\nOpen --> Closed [[tracking]] : finish [Ready] / seal');
  assert.ok(result.ok);
  const { kind, trigger, guard, effect, link } = result.input.edges[0];
  assert.deepEqual([kind, trigger, guard, effect, link], ['transition', 'finish', 'Ready', 'seal', { href: 'tracking' }]);
  assert.equal(result.diagnostics[0].code, 'text-relationship-link-extension');
});

test('detects implicit Component and Use Case diagrams through the linked relationship', () => {
  for (const [source, family] of [['[Track] --> [Count]', 'component'], ['(Track) --> (Count)', 'use-case']]) {
    const result = compile(source + ' [[tracking]] : reads');
    assert.ok(result.ok);
    assert.equal(result.input.type, family);
    assert.equal(result.input.edges[0].link.href, 'tracking');
    assert.equal(result.diagnostics[0].code, 'text-relationship-link-extension');
  }
});

test('retains separate classifier and relationship destinations in the same diagram', () => {
  const result = compile('class Box [[box]]\nclass Rack\nRack --> Box [[route]] : keeps');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].link.href, 'box');
  assert.equal(result.input.edges[0].link.href, 'route');
});
