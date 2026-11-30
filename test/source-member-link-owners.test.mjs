import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '@inkstick/core';

test('a member arrow can introduce the first two classes and report both absent rows', () => {
  const source = '@startuml\nBundle::tracking --> Report::bundleId\n@enduml';
  const result = validate(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.diagram.type, 'class');
  assert.deepEqual(result.diagram.nodes.map(node => node.id), ['Bundle', 'Report']);
  const [edge] = result.diagram.edges;
  assert.deepEqual([edge.from, edge.to, edge.fromMember, edge.toMember], ['Bundle', 'Report', undefined, undefined]);
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location]), [
    ['text-notation-noop', { line: 2, column: 9 }],
    ['text-notation-noop', { line: 2, column: 30 }],
  ]);
  const conversation = validate('Bundle --> Report::status');
  assert.equal(conversation.diagram.type, 'sequence');
});

test('using the display name of an aliased classifier keeps the actual alias independent', () => {
  const base = 'class "Transfer queue" as Queue { +id: Integer }\nclass Archive { +copy: Integer }\n';
  const source = base + '"Transfer queue::id" --> Archive::copy';
  const result = validate(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const [queue, archive, other] = result.diagram.nodes;
  assert.deepEqual([queue.id, queue.label, archive.id, other.label, other.qualifiedName], [
    'Queue', 'Transfer queue', 'Archive', 'Transfer queue', ['Transfer queue'],
  ]);
  const [edge] = result.diagram.edges;
  assert.deepEqual([edge.from, edge.to, edge.fromMember, edge.toMember], [other.id, 'Archive', undefined, 'copy']);
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.column]), [['text-notation-noop', 18]]);
  const alias = validate(base + 'Queue::id --> Archive::copy');
  assert.equal(alias.diagram.edges[0].fromMember, 'id');
  assert.equal(alias.diagram.nodes.length, 2);
  const interaction = validate('participant "A::B" as A\nparticipant Z\nA -> Z: message');
  assert.equal(interaction.diagram.type, 'sequence');
});
