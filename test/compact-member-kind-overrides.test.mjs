import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, diagram, parseText, render, rendererNames } from '@inkstick/core';

test('lowercase kind modifiers preserve the written caption and choose its compartment', () => {
  for (const kind of ['class', 'interface']) {
    const model = parseText(`${kind} Station {\n  {field} +onReceipt()\n  {method} -prepare\n  {method}{field} #validate()\n}`);
    const [node] = model.nodes;
    assert.deepEqual(node.attributes, [{ name: '+onReceipt()', display: '+onReceipt()', visibility: 'public' }]);
    assert.deepEqual(node.operations, [
      { name: 'prepare', display: '-prepare', visibility: 'private', parameters: [] },
      { name: 'validate', visibility: 'protected', parameters: [] },
    ]);
  }
});

test('enumeration literals retain raw source and structured display roles; custom sections retain addresses', () => {
  const model = parseText('enum Phase {\n  {field} +running()\n  {field}{method} #stopped\n}');
  assert.deepEqual(model.nodes[0].body, ['{field} +running()', '{field}{method} #stopped']);
  assert.deepEqual(model.nodes[0].bodyPresentations, {
    0: { display: '+running()', displayKind: 'field', visibility: 'public' },
    1: { display: '#stopped', displayKind: 'method', visibility: 'protected' },
  });
  const scoped = compileText('enum Phase {\n-- Values --\n  {method} running\n}');
  assert.equal(scoped.input.nodes[0].memberCompartments[1].rows[0].presentation.displayKind, 'method');
  assert.equal(scoped.sourceMap['nodes.0.memberCompartments.1.rows.0.presentation'].line, 3);
});

test('the compact Object example preserves slots and filters the overlapping field roles', async () => {
  const source = await readFile(new URL('../examples/compact-member-kind-overrides.ink', import.meta.url), 'utf8');
  const parsed = compileText(source);
  assert.equal(parsed.ok, true);
  const [node] = parsed.input.nodes;
  assert.equal(node.operations.length, 0);
  for (const index of [0, 1]) {
    assert.equal(node.attributes[index].displayKind, 'method');
    assert.equal(node.attributes[index].filterAsField, true);
    assert.equal(parsed.sourceMap[`nodes.0.attributes.${index}.filterAsField`].line, 4 + index);
  }
  for (const renderer of rendererNames) {
    const { layout } = await render(parsed.input, { renderer });
    assert.deepEqual(layout.nodes[0].compartments.flat().map(row => row.text), ['flush()']);
  }
});

test('inactive kind markers and empty modifier rows preserve physical diagnostics', () => {
  const result = compileText('\uFEFFclass Station {\r\n\t{FIELD} -lookup()\r\n\t{Method}\r\n\t{STATIC} +tag\r\n}');
  assert.equal(result.ok, true);
  const [node] = result.input.nodes;
  assert.deepEqual(node.operations, [{ name: 'lookup', visibility: 'private', parameters: [] }]);
  assert.deepEqual(node.attributes, [{ name: 'tag', visibility: 'public', static: true }]);
  assert.deepEqual(result.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.location.line, diagnostic.location.column]), [
    ['text-member-noop', 2, 2], ['text-member-noop', 3, 2], ['text-member-noop', 3, 2],
  ]);
  assert.ok(result.diagnostics.every(diagnostic => diagnostic.hint && diagnostic.sourceLine));
});

test('escaped signs and lone visibility marks stay literal through source and drawing', async () => {
  const source = await readFile(new URL('../examples/member-literal-visibility.ink', import.meta.url), 'utf8');
  const parsed = compileText(source);
  assert.equal(parsed.ok, true);
  const [owner] = parsed.input.nodes;
  assert.deepEqual(owner.attributes, [
    { name: '#ledger', display: '#ledger', literalPrefix: true },
    { name: '~warehouse', display: '~warehouse', literalPrefix: true, static: true },
  ]);
  assert.ok(owner.operations.every(member => member.literalPrefix && member.visibility === undefined));
  const located = parsed.sourceMap['nodes.0.attributes.1.literalPrefix'];
  assert.deepEqual([located.line, located.column], [5, 12]);
  for (const renderer of rendererNames) {
    const { svg } = await render(parsed.input, { renderer });
    for (const value of ['#ledger', '~warehouse', '+submit()', '+']) assert.ok(svg.includes(`>${value}</text>`));
    assert.equal(svg.includes('data-visibility-icon'), false);
  }
});

test('JSON and builders protect a literal name in Creole without requiring a display override', async () => {
  const model = diagram('class', { textFormat: 'creole' }).class('Log', 'Log', {
    attributes: [
      { name: '#receipt', literalPrefix: true },
      { name: '~route', literalPrefix: true },
      { name: '#batch', literalPrefix: true, visibility: 'protected' },
    ],
  }).build();
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    for (const label of ['#receipt', '~route', '#batch']) assert.ok(svg.includes(`>${label}</text>`));
    assert.ok(svg.includes('data-visibility-icon'));
  }
  const scoped = compileText('enum Transit {\n-- Captions --\n  {static} \\#arrived\n}');
  assert.equal(scoped.ok, true);
  const literal = scoped.sourceMap['nodes.0.memberCompartments.1.rows.0.presentation.literalPrefix'];
  assert.deepEqual([literal.line, literal.column], [3, 12]);
});
