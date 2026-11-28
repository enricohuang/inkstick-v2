import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, renderSvg, rendererNames } from '@inkstick/core';

const declaration = body => `component Gate {\n${body}\n}\ncomponent Client\nClient --> p`;
const compile = source => compileText(source, { sourceName: 'ports.ink' });
const port = result => result.input.nodes[0].ports[0];
const example = await readFile(new URL('../examples/port-source-urls.ink', import.meta.url), 'utf8');

for (const renderer of rendererNames) {
  test(`${renderer} keeps the linked caption in the source port example`, async () => {
    const result = compile(example);
    assert.ok(result.ok);
    assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code), ['text-port-paint-noop', 'text-notation-noop']);
    const svg = await renderSvg(result.input, { renderer });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const links = Array.from(doc.getElementsByTagName('a'));
    assert.deepEqual([...new Set(links.map(link => link.getAttribute('href')))], ['https://example.org/collection']);
    assert.ok(doc.documentElement.textContent.includes('Awaiting dispatch'));
  });
}

test('admits attached and spaced URL suffixes with physical source locations', () => {
  for (const [space, column] of [['', 9], [' ', 10]]) {
    const result = compile(declaration(`  port p${space}[[https://example.org/check]]`));
    assert.ok(result.ok);
    assert.deepEqual(port(result), { id: 'p', side: 'east' });
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column, file: 'ports.ink' });
  }
});

test('keeps alias, caption, stereotype, tag and paint independent of the port URL', () => {
  const result = compile(declaration('  portin "Arrival" as p<<Routing>>[[guide{Hint} Ignore me]]$ready#pink'));
  assert.ok(result.ok);
  assert.deepEqual(port(result), {
    id: 'p', label: 'Arrival', side: 'west', stereotype: 'Routing', tags: ['ready'], style: { background: 'pink' },
  });
  assert.equal(result.input.edges[0].to, 'Gate.p');
  assert.equal(result.diagnostics[0].message, 'Port declaration URLs have no native hyperlink effect.');
});

test('admits URL fragments, quoted targets with braces and tooltip-only links', () => {
  for (const target of ['#queue', '"https://example.org/{id}"{Tooltip} Label', '{Open the register}']) {
    const result = compile(declaration(`  port p as "Arrival" [[${target}]]`));
    assert.ok(result.ok);
    assert.equal(port(result).label, 'Arrival');
    assert.equal(port(result).link, undefined);
  }
});

test('warns on each reopened declaration and retains the alias identity and accumulated tags', () => {
  const result = compile(declaration('  port p [[first]] $first\n  port p [[second]] $second'));
  assert.ok(result.ok);
  assert.deepEqual(port(result), { id: 'p', side: 'east', tags: ['first', 'second'] });
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.location.line), [2, 3]);
});

test('reports the port URL warning after metadata and paint warnings', () => {
  const result = compile(declaration('  port p <<<hidden>>> [[guide]] #pink;line.bold'));
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code),
    ['text-port-stereotype-noop', 'text-port-paint-noop', 'text-port-paint-noop']);
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.location.column), [10, 39, 23]);
});

for (const [input, code, message, column] of [
  ['[[]]', 'text-syntax', 'An element link needs a URL or tooltip.', 10],
  ['[[missing', 'text-syntax', 'Unclosed hyperlink.', 10],
  ['[[[guide]]]', 'text-syntax', 'Too many opening hyperlink brackets.', 10],
  ['[[data:text/plain,Roadmap]]', 'text-unsupported', 'This hyperlink target is not supported.', 10],
  ['[[ "guide]]', 'text-syntax', 'Unclosed quoted link target.', 13],
  ['[[first]] [[second]]', 'text-syntax', 'A port declaration has two hyperlinks.', 20],
  ['#pink [[guide]]', 'text-syntax', 'Unexpected text "[[guide]]".', 16],
]) {
  test(`reports the port URL syntax and position for ${input}`, () => {
    const result = compile(declaration(`  port p ${input}`));
    assert.equal(result.ok, false);
    const diagnostic = result.diagnostics[0];
    assert.equal(diagnostic.code, code);
    assert.equal(diagnostic.message, message);
    assert.deepEqual(diagnostic.location, { line: 2, column, file: 'ports.ink' });
  });
}

test('parses url of and url for in order and keeps url available as a relationship endpoint', () => {
  const result = compile(declaration('  port "Arrival" as p') + '\nurl of p is [[guide]]\nurl --> p\n  url for "p" is [[#check]]');
  assert.ok(result.ok);
  assert.deepEqual(port(result), { id: 'p', side: 'east', label: 'Arrival' });
  assert.deepEqual(result.diagnostics.map(diagnostic => [diagnostic.message, diagnostic.location.line, diagnostic.location.column]), [
    ['Port URL directives have no native hyperlink effect.', 6, 13],
    ['Port URL directives have no native hyperlink effect.', 8, 18],
  ]);
  assert.equal(result.input.edges[1].from, 'url');
  assert.equal(result.input.edges[1].to, 'Gate.p');
});

test('recognizes quoted source names and directives inside the owner block', () => {
  const result = compile('component Gate {\n  port "loading dock"\n  url of "loading dock" is [[guide]]\n}\ncomponent Client\nClient --> "loading dock"');
  assert.ok(result.ok);
  assert.equal(port(result).label, 'loading dock');
  assert.equal(port(result).link, undefined);
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 28, file: 'ports.ink' });
});

test('resolves directive identity in source order and does not substitute captions', () => {
  for (const source of [
    'url of p is [[guide]]\n' + declaration('  port "Arrival" as p'),
    declaration('  port "Arrival" as p') + '\nurl of "Arrival" is [[guide]]',
    declaration('  port "Arrival" as p') + '\nurl of Gate.p is [[guide]]',
  ]) {
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'A URL directive needs an earlier element or port declaration or reference.');
    assert.equal(result.diagnostics[0].location.column, 8);
  }
});

test('validates complete directive syntax before resolving the target', () => {
  for (const [fragment, message, column] of [
    ['url p [[guide]]', 'Malformed URL directive.', 1],
    ['url of p [[guide]]', 'Expected is before the hyperlink.', 10],
    ['url of p is guide', 'Expected [[URL]] after is.', 13],
    ['url of p is [[guide]] extra', 'Unexpected text "extra".', 23],
    ['url of missing is [[ "x"{bad]]', 'Invalid quoted-target tooltip.', 25],
  ]) {
    const result = compile(declaration('  port p') + '\n' + fragment);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.column, column);
  }
});
