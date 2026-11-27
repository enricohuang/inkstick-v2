import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/use-case.ink', import.meta.url), 'utf8');

test('compact Use Case subject scopes keep aliases and stable endpoint roles', async () => {
  const model = parseText(fixture);
  assert.equal(model.type, 'use-case');
  assert.equal(model.nodes[0].kind, 'actor');
  assert.equal(model.nodes[1].kind, 'system');
  assert.deepEqual(model.nodes[3].qualifiedName, ['Locker', 'Verify']);
  assert.deepEqual(model.edges.map(({ from, to, kind }) => [from, to, kind]), [
    ['Recipient', 'Collect', 'association'], ['Collect', 'Verify', 'include'], ['Help', 'Collect', 'extend'],
  ]);
  const { svg } = await render(model);
  assert.match(svg, />«include»<\/text>/);
  assert.match(svg, />extends<\/text>/);
});

test('bare actor declarations still identify Sequence in a conversation', () => {
  assert.equal(parseText('actor Recipient\nRecipient -> Locker: request code').type, 'sequence');
  assert.equal(parseText('usecase Verify\nactor Recipient\nRecipient --> Verify').type, 'use-case');
});

test('delimited implicit endpoints create an actor and an oval by their logical names', () => {
  const model = parseText(':Parcel recipient: -- (Verify pickup code)');
  const [actor, oval] = model.nodes;
  assert.deepEqual(actor.qualifiedName, ['Parcel recipient']);
  assert.deepEqual(oval.qualifiedName, ['Verify pickup code']);
  assert.deepEqual([actor.kind, oval.kind], ['actor', 'usecase']);
  assert.deepEqual([model.edges[0].from, model.edges[0].to], [actor.id, oval.id]);
});

test('dotted Include and Extend captions retain spelling and suppress an extra generated keyword', () => {
  const prefix = 'usecase Gate\nusecase Help\n';
  const model = parseText(prefix + 'Gate ..> Help : include\nGate <.. Help : <<extend>>');
  const [include, extend] = model.edges;
  assert.deepEqual([include.kind, include.label, include.showKindLabel], ['include', 'include', false]);
  assert.deepEqual([extend.kind, extend.label, extend.showKindLabel], ['extend', '«extend»', false]);
  assert.deepEqual([extend.from, extend.to], ['Help', 'Gate']);
});

test('arbitrary text and actor participation do not promote edges to Use Case relations', () => {
  const model = parseText('actor Guest\nusecase Gate\nusecase Check\nGuest ..> Gate : include\nGate --> Check : extend\nGate ..> Check : <<extend>> [manual entry]');
  assert.deepEqual(model.edges.map(edge => [edge.kind, edge.showKindLabel, edge.label]), [
    ['dependency', undefined, 'include'], ['directed-association', undefined, 'extend'],
    ['dependency', undefined, '«extend» [manual entry]'],
  ]);
});

test('rendered name data and source positions identify the quoted declaration token', () => {
  const result = compileText('diagram use-case\n  usecase "Read code" as Read');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].id, 'Read');
  assert.deepEqual(result.sourceMap['nodes.0.label'], { line: 2, column: 11 });
});
