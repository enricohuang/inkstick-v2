import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-leading-dash-names.ink', import.meta.url), 'utf8');

test('dash spellings retain safe identities, display and qualified paths', async () => {
  const model = parseText(example);
  const [desk, intake, dock, manifest] = model.nodes;
  assert.match(desk.id, /^_text_element_\d+$/);
  assert.deepEqual(desk.qualifiedName, ['-Desk']);
  assert.equal(desk.label, 'Pickup desk');
  assert.deepEqual(intake.qualifiedName, ['-Intake']);
  assert.deepEqual(dock.qualifiedName, ['-Intake', 'Dock']);
  assert.equal(dock.parent, intake.id);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [[desk.id,dock.id],[dock.id,manifest.id]]);
  for (const renderer of ['inkstick','excalidraw']) {
    const { svg } = await render(model, { renderer });
    assert.ok(svg.includes('send the package'));
    assert.ok(svg.includes('Pickup desk'));
  }
});

test('adjacent arrows split from names while list and Sequence contexts keep their grammar', () => {
  for (const source of ['-Sender->Receiver','Sender->-Receiver','-Sender -> -Receiver','-Sender --[bold]> Receiver']) {
    const model = parseText(source);
    assert.equal(model.type, 'class');
    assert.equal(model.edges[0].kind, 'directed-association');
  }
  assert.equal(parseText('-Sender').type, 'activity');
  assert.equal(parseText('-Sender -- Receiver').nodes[0].label, 'Sender -- Receiver');
  assert.equal(parseText('-Sender --> Receiver\n:Record;').nodes[0].label, 'Sender --> Receiver');
  assert.equal(parseText('--> Receiver').type, 'sequence');
  assert.equal(parseText('-class Sender').nodes[0].visibility, 'private');
});

test('original include span identifies the dashed operand and malformed decoration', () => {
  const result = compileText('!include connectors.ink', {
    sourceName: 'route.ink',
    include: createMemoryIncludeResolver({ 'connectors.ink': '  -Clerk -> Station' }),
  });
  assert.ok(result.ok);
  const expected = {
    line: 1, column: 3, file: 'connectors.ink', expansionTrace: [{ line: 1, column: 1, file: 'route.ink' }],
  };
  assert.deepEqual(result.sourceMap['nodes.0.qualifiedName'], expected);
  assert.deepEqual(result.sourceMap['edges.0.from'], expected);
  const broken = compileText('class Scope.-Clerk\nScope.-Clerk --> Station');
  assert.equal(broken.ok, false);
  assert.equal(broken.diagnostics[0].location.column, 6);
  const quoted = parseText('class Scope.-Clerk\n"Scope.-Clerk" --> Station');
  assert.deepEqual(quoted.nodes[1].qualifiedName, ['Scope', '-Clerk']);
  assert.equal(quoted.edges[0].from, quoted.nodes[1].id);
});
