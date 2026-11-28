import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, extractDiagramMetadata, parseModel, renderSvg, rendererNames, validateModel } from '@inkstick/core';

const text = body => `component Gate {\n${body}\n}\ncomponent Client\nClient --> p`;
const compile = body => compileText(text(body), { sourceName: 'port.ink' });
const port = result => result.input.nodes[0].ports[0];
const all = (element, kind) => Array.from(element.getElementsByTagName(kind));
const portGroup = (doc, id) => all(doc, 'g').find(group => group.getAttribute('data-port') === id);
const example = await readFile(new URL('../examples/port-metadata.ink', import.meta.url), 'utf8');

for (const renderer of rendererNames) {
  test(`${renderer} selects port paint by stereotype and preserves the independent caption`, async () => {
    const result = compile('  port "Request ready" as p $priority <<Routing>>');
    assert.ok(result.ok);
    const input = structuredClone(result.input);
    input.styleRules = [{ selector: { target: 'port', stereotype: 'Routing' }, style: { background: '#cbdce9', color: '#2c4667' } }];
    const svg = await renderSvg(input, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const group = portGroup(doc, 'p');
    assert.ok(all(group, 'path').some(path => path.getAttribute('stroke') === '#2c4667'));
    assert.equal(all(group, 'text')[0].textContent, 'Request ready');
    const { model } = extractDiagramMetadata(svg);
    assert.deepEqual(model.nodes[0].ports[0], port(result));
  });

  test(`${renderer} runs the port metadata example with both owner-local captions`, async () => {
    const svg = await renderSvg(example, { renderer });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    assert.deepEqual(all(portGroup(doc, 'intake'), 'text').map(text => text.textContent), ['Incoming parcel']);
    assert.deepEqual(all(portGroup(doc, 'dispatch'), 'text').map(text => text.textContent), ['Dispatch notice']);
  });
}

test('deduplicates attached and spaced tags in declaration order and tracks the latest spelling', () => {
  const result = compile('  port p$fast $find $review $find');
  assert.ok(result.ok);
  assert.deepEqual(port(result).tags, ['fast', 'find', 'review']);
  assert.deepEqual(result.sourceMap['nodes.0.ports.0.tags.1'], { line: 2, column: 29, file: 'port.ink' });
});

test('admits Unicode tags with dots, colon and hyphen', () => {
  const result = compile('  port p $上游 $net-v2 $check:two $branch.pending');
  assert.ok(result.ok);
  assert.deepEqual(port(result).tags, ['上游', 'net-v2', 'check:two', 'branch.pending']);
});

test('attaches tags and an ordinary label to the alias before parsing paint', () => {
  const result = compile('  portin "Incoming" as p$review <<route>>#pink');
  assert.ok(result.ok);
  assert.deepEqual(port(result), { id: 'p', side: 'west', label: 'Incoming', tags: ['review'], stereotype: 'route', style: { background: 'pink' } });
  assert.equal(result.input.edges[0].to, 'Gate.p');
});

test('reopening adds tags and retains stereotype labels when the new declaration omits them', () => {
  const result = compile('  port p $first <<Routing>>\n  port p $second');
  assert.ok(result.ok);
  assert.deepEqual(port(result).tags, ['first', 'second']);
  assert.equal(port(result).stereotype, 'Routing');
  assert.equal(result.sourceMap['nodes.0.ports.0.stereotype'].line, 2);
});

test('reopening with an explicit label replaces all earlier stereotype groups and source origins', () => {
  const result = compile('  port p <<First>> <<Second>>\n  port p <<Routing>>');
  assert.ok(result.ok);
  assert.equal(port(result).stereotype, 'Routing');
  assert.equal(port(result).stereotypes, undefined);
  assert.equal(result.sourceMap['nodes.0.ports.0.stereotypes.0'], undefined);
  assert.equal(result.sourceMap['nodes.0.ports.0.stereotype'].line, 3);
});

test('keeps repeated and adjacent ordinary groups in order', () => {
  const result = compile('  port p<<One>><<two>><<One>>');
  assert.ok(result.ok);
  assert.deepEqual(port(result).stereotypes, ['One', 'two', 'One']);
  assert.equal(port(result).stereotype, undefined);
});

test('retains an explicit blank style key and the authored angle-bearing label', () => {
  const result = compile('  port p << >> << <gate> >>');
  assert.ok(result.ok);
  assert.deepEqual(port(result).stereotypes, [{ name: '', label: ' ' }, { name: '<gate>', label: '<< <gate> >>', delimiters: 'none' }]);
});

test('admits inactive triple groups and preserves active groups on the same declaration', () => {
  const result = compile('  port p <<One>> <<<network>>> <<Two>>');
  assert.ok(result.ok);
  assert.deepEqual(port(result).stereotypes, ['One', 'Two']);
  assert.equal(result.diagnostics[0].code, 'text-port-stereotype-noop');
  assert.equal(result.diagnostics[0].location.column, 18);
});

test('an explicit inactive group clears prior bindings without changing the endpoint', () => {
  const result = compile('  port p $review <<Routing>>\n  port p <<<network>>');
  assert.ok(result.ok);
  assert.deepEqual(port(result), { id: 'p', side: 'east', tags: ['review'] });
  assert.equal(result.sourceMap['nodes.0.ports.0.stereotype'], undefined);
  assert.equal(result.input.edges[0].to, 'Gate.p');
});

test('refuses malformed tags and leaves quoted names available for the port itself', () => {
  for (const spelling of ['$', '$$noise', '$"qa team"', '$.leading']) {
    const result = compile('  port p ' + spelling);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Invalid port tag.');
    assert.equal(result.diagnostics[0].location.column, 10);
  }
});

test('refuses empty ordinary groups and missing closing pairs', () => {
  for (const [spelling, message] of [['<<>>', 'An empty port stereotype group is malformed.'], ['<<routing', 'Unclosed port stereotype group.']]) {
    const result = compile('  port p ' + spelling);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.column, 10);
  }
});

test('reports metadata and inline paint warnings in token order', () => {
  const result = compile('  port p <<<network>>> #pink;line.bold');
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['text-port-stereotype-noop', 'text-port-paint-noop']);
});

test('retains the same metadata through the builder and canonical JSON', () => {
  const input = diagram('component').component('Gate', 'Gate', { ports: [{ id: 'p', tags: ['review'], stereotypes: ['One', 'Two'] }] }).build();
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(input))), input);
});

test('rejects a conflict between single and ordered labels on a canonical port', () => {
  const result = validateModel({ type: 'component', nodes: [{ id: 'Gate', kind: 'component', ports: [{ id: 'p', stereotype: 'One', stereotypes: ['Two'] }] }] });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'stereotype-conflict');
  assert.equal(result.diagnostics[0].path, 'nodes.0.ports.0.stereotypes');
});
