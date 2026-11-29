import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const file = 'prefix.ink';
const sample = await readFile(new URL('../examples/source-link-prefixes.ink', import.meta.url), 'utf8');
const compile = source => compileText(source, { sourceName: file });
const model = result => { assert.ok(result.ok); return result.input; };
const first = 'https://example.org/warehouse/';
const final = 'https://example.net/guide/';
const root = value => 'skinparam topurl ' + value;
const doc = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const hrefs = svg => [...new Set(Array.from(doc(svg).getElementsByTagName('a'), anchor => anchor.getAttribute('href')).filter(Boolean))].sort();

for (const renderer of rendererNames) {
  test(`${renderer} uses the captured prefix on owners and the final prefix on inline captions`, async () => {
    const svg = await renderSvg(sample, { renderer, metadata: true });
    assert.deepEqual(hrefs(svg), [final + 'form', final + 'index', first + 'overview', first + 'records', first + 'review'].sort());
    const { model } = extractDiagramMetadata(svg);
    assert.equal(model.linkOptions.topUrl, final);
    assert.deepEqual(model.nodes.map(node => node.link.baseUrl), [first, first]);
    assert.equal(model.edges[0].link.baseUrl, first);
  });
}

test('captures the most recent preceding prefix and its command location', () => {
  const result = compile([root(first), root(final), 'class Ledger [[guide]]'].join('\n'));
  const input = model(result);
  assert.equal(input.linkOptions.topUrl, final);
  assert.deepEqual(input.nodes[0].link, { href: 'guide', baseUrl: final });
  assert.deepEqual(result.sourceMap['nodes.0.link.baseUrl'], { file, line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['linkOptions.topUrl'], { file, line: 2, column: 18 });
});

test('freezes an empty prefix when the first explicit owner link precedes topurl', () => {
  const result = compile(['class A [[early]]', root(final), 'class B [[later]]'].join('\n'));
  assert.deepEqual(model(result).nodes.map(node => node.link.baseUrl), ['', '']);
  assert.equal(result.input.linkOptions.topUrl, final);
  assert.deepEqual(result.sourceMap['nodes.1.link.baseUrl'], { file, line: 3, column: 9 });
});

test('a tooltip or absolute first URL establishes the same base capture point', () => {
  for (const link of ['[[{Read the guide}]]', '[[mailto:guide@example.org]]']) {
    const result = compile([`class A ${link}`, root(final), 'class B [[relative]]'].join('\n'));
    assert.equal(model(result).nodes[0].link.baseUrl, undefined);
    assert.equal(result.input.nodes[1].link.baseUrl, '');
    assert.equal(result.sourceMap['nodes.0.link.baseUrl'], undefined);
  }
});

test('preserves absolute URL schemes and snapshots only relative owner links', () => {
  const result = compile([root(first), 'class A [[https://example.net/about]]', 'class B [[relative]]'].join('\n'));
  assert.deepEqual(model(result).nodes.map(node => node.link), [
    { href: 'https://example.net/about' }, { href: 'relative', baseUrl: first },
  ]);
  assert.deepEqual(result.sourceMap['nodes.1.link.baseUrl'], { file, line: 1, column: 1 });
});

test('preserves the literal prefix and leading slash or fragment when drawing', async () => {
  const result = compile([root(first), 'class A [[/guide]]', 'class B [[#check]]'].join('\n'));
  assert.deepEqual(hrefs(await renderSvg(model(result))), [first + '#check', first + '/guide']);
});

test('a recognized inactive port suffix participates in the source base capture', () => {
  const result = compile(['component Rack {', '  port intake [[handbook]]', '}', root(final), 'component Desk [[manual]]'].join('\n'));
  const input = model(result);
  assert.equal(input.nodes[0].ports[0].link, undefined);
  assert.deepEqual(input.nodes[1].link, { href: 'manual', baseUrl: '' });
  assert.equal(result.diagnostics[0].code, 'text-port-paint-noop');
});

test('an inactive port URL directive also establishes the first source link', () => {
  const result = compile(['component Rack {', '  port intake', '}', 'url of intake is [[handbook]]', root(final), 'component Desk [[manual]]'].join('\n'));
  const input = model(result);
  assert.equal(input.nodes[1].link.baseUrl, '');
  assert.equal(result.diagnostics[0].code, 'text-notation-noop');
});

test('retains a quoted base spelling as authored', () => {
  const result = compile([root('""'), 'class A [[guide]]'].join('\n'));
  assert.equal(model(result).linkOptions.topUrl, '""');
  assert.equal(result.input.nodes[0].link.baseUrl, '""');
});

test('uses the property position within an unnamed brace block', () => {
  const result = compile(['skinparam {', '  topurl ' + first, '}', 'class A [[guide]]'].join('\n'));
  assert.equal(model(result).nodes[0].link.baseUrl, first);
  assert.deepEqual(result.sourceMap['nodes.0.link.baseUrl'], { file, line: 2, column: 3 });
  assert.deepEqual(result.sourceMap['linkOptions.topUrl'], { file, line: 2, column: 10 });
});

test('an updating directive retains the captured prefix and gives the link its new own origin', () => {
  const result = compile(['class Ledger [[old]]', root(final), 'url of Ledger is [[new]]'].join('\n'));
  assert.deepEqual(model(result).nodes[0].link, { href: 'new', baseUrl: '' });
  assert.deepEqual(result.sourceMap['nodes.0.link.baseUrl'], result.sourceMap['nodes.0.link']);
  assert.deepEqual(result.sourceMap['nodes.0.link'], { file, line: 3, column: 18 });
});

test('reports a disallowed base scheme at the exact value', () => {
  const result = compile([root('data:text/plain,guide'), 'class A [[guide]]'].join('\n'));
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].message, 'This hyperlink base is not supported.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 18 });
});

test('a qualified prefix emits a warning and has no root binding', () => {
  const result = compile(['skinparam topurl<<Draft>> ' + first, 'class A [[guide]]'].join('\n'));
  assert.deepEqual(model(result).nodes[0].link, { href: 'guide' });
  assert.equal(result.input.linkOptions, undefined);
  assert.equal(result.diagnostics[0].message, 'Stereotype-qualified topurl has no native link navigation effect; use the global parameter.');
});

test('adds a base snapshot only when the source supplies a diagram prefix', () => {
  const result = compile('class A [[guide]]');
  assert.deepEqual(model(result).nodes[0].link, { href: 'guide' });
  assert.equal(result.sourceMap['nodes.0.link.baseUrl'], undefined);
  assert.equal(result.input.linkOptions, undefined);
});

test('inline-only captions leave the first owner capture for later source', () => {
  const result = compile(['class "Desk [[guide Guide]]" as Desk', root(first), 'class Ledger [[entry]]'].join('\n'));
  assert.equal(model(result).nodes[0].link, undefined);
  assert.equal(result.input.nodes[1].link.baseUrl, first);
});

test('a nested Sequence route captures the base for later participants', () => {
  const result = compile(['participant A', 'alt accepted', 'A -> B [[step]] : record', 'end', root(final), 'participant C [[help]]'].join('\n'));
  const input = model(result);
  assert.equal(input.events[0].operands[0].events[0].link.baseUrl, '');
  assert.equal(input.participants.find(participant => participant.id === 'C').link.baseUrl, '');
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.link.baseUrl'], { file, line: 3, column: 8 });
});

test('reorders participant link origins with existing Sequence lifeline identities', () => {
  const result = compile([root(first), 'participant A [[guide]]', 'participant B', 'participant A', root(final)].join('\n'));
  const input = model(result);
  assert.deepEqual(input.participants.map(participant => participant.id), ['B', 'A']);
  assert.equal(input.participants[1].link.baseUrl, first);
  assert.deepEqual(result.sourceMap['participants.1.link.baseUrl'], { file, line: 1, column: 1 });
  assert.equal(result.sourceMap['participants.0.link.baseUrl'], undefined);
});
