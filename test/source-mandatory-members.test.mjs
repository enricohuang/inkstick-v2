import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/mandatory-member-source.ink', import.meta.url), 'utf8');

test('leading stars retain typed fields, methods and a separate Enum literal presentation', async () => {
  const model = parseText(fixture);
  const counter = model.nodes.find(node => node.id === 'Counter');
  assert.equal(counter.kind, 'class');
  assert.equal(counter.classifierNotation, 'entity');
  assert.deepEqual(counter.attributes[0], { name: 'sealId', type: 'String', mandatory: true });
  assert.equal(counter.attributes[1].display, '**required receiving note**');
  assert.deepEqual(counter.operations[0], { name: 'record', parameters: [], static: true, mandatory: true });
  const literal = model.nodes.find(node => node.id === 'Status').memberCompartments[1].rows[0];
  assert.deepEqual(literal, { kind: 'literal', member: '* Received', presentation: { display: 'Received', mandatory: true, displayKind: 'field' } });
  assert.equal(model.nodes.find(node => node.kind === 'note').attachment.member, 'sealId');
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    assert.equal([...svg.matchAll(/data-mandatory-icon=/g)].length, 4);
    assert.match(svg, /Keep the received seal number/);
  }
});

test('a physical include maps the marker after modifiers to its origin in an ordered compartment', () => {
  const statement = '  {static} * file()';
  const result = compileText('class Counter {\n-- Recording --\n!include rows.ink\n}', { sourceName: 'main.ink',
    include: createMemoryIncludeResolver({ 'rows.ink': statement }) });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const row = result.input.nodes[0].memberCompartments[1].rows[0];
  assert.equal(row.member.static, true);
  assert.equal(row.member.mandatory, true);
  assert.deepEqual(result.sourceMap['nodes.0.memberCompartments.1.rows.0.member.mandatory'], {
    file: 'rows.ink', line: 1, column: statement.indexOf('*') + 1,
    expansionTrace: [{ file: 'main.ink', line: 3, column: 1 }],
  });
});

test('quoted-looking markers and physical State description rows stay literal', async () => {
  const model = parseText('class Counter {\n* -literal\n+ * public caption\n\\* escaped\n**strong**\n*\n}');
  const rows = model.nodes[0].attributes;
  assert.equal(rows[0].literalPrefix, true);
  assert.equal(rows[0].visibility, undefined);
  assert.equal(rows[1].visibility, 'public');
  assert.equal(rows[1].mandatory, undefined);
  assert.deepEqual(rows.slice(2), ['\\* escaped', '**strong**', '*']);
  const state = await render('state Counter : * reporting list');
  assert.doesNotMatch(state.svg, /data-mandatory-icon=/);
});
