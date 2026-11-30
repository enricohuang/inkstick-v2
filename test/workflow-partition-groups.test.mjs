import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseDiagram, PartitionGroupSchema, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-partition-groups.json', import.meta.url), 'utf8'));

const changeNode = (id, fields) => ({ ...example, nodes: example.nodes.map(node => node.id === id ? { ...node, ...fields } : node) });

test('builders and JSON retain the logical group and the actual owners independently', () => {
  const built = diagram('activity').partitionGroup('inspection').partitionGroup('checks', 'inspection')
    .swimlane('intake', 'Intake').swimlane('archive', 'Archive')
    .within('intake', b => b.group('inspection', 'Inspection', group => group.group('checks-intake', 'Checks', checks =>
      checks.action('receive', 'Record seal number'), { partitionGroup: 'checks' }), { partitionGroup: 'inspection' }))
    .within('archive', b => b.group('inspection-archive', 'Inspection', group => group.group('checks-archive', 'Checks', checks =>
      checks.action('file', 'File the inspection result'), { partitionGroup: 'checks' }), { partitionGroup: 'inspection' }))
    .connect('receive', 'file').build();
  const canonical = parseDiagram(example);
  assert.deepEqual(PartitionGroupSchema.parse(built.partitionGroups[1]), { id: 'checks', parent: 'inspection' });
  const identity = model => model.nodes.map(({ id, parent, partitionGroup }) => [id, parent, partitionGroup]).sort((a, b) => a[0].localeCompare(b[0]));
  assert.deepEqual(identity(built), identity(canonical));
  assert.deepEqual(built.partitionGroups, canonical.partitionGroups);
  assert.deepEqual(built.edges, canonical.edges);
});

test('shared partitions enforce one correctly owned slice per lane', () => {
  for (const [data, code, path] of [
    [changeNode('inspection-archive', { parent: 'intake' }), 'partition-group', 'partitionGroups.0'],
    [changeNode('checks-archive', { parent: 'archive' }), 'partition-group', 'nodes.5.parent'],
    [changeNode('checks-archive', { partitionGroup: 'unmapped' }), 'partition-group', 'nodes.5.partitionGroup'],
    [{ ...example, partitionGroups: [...example.partitionGroups, { id: 'inspection' }] }, 'partition-group', 'partitionGroups.2.id'],
    [{ ...example, partitionGroups: [{ id: 'inspection', parent: 'checks' }, example.partitionGroups[1]] }, 'partition-group-cycle', 'partitionGroups.0.parent'],
    [{ ...example, edges: [{ from: 'inspection', to: 'file', kind: 'control-flow' }] }, 'partition-group-endpoint', 'edges.0'],
  ]) {
    const result = validateModel(data);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(issue => issue.code === code && issue.path === path), JSON.stringify(result.diagnostics));
  }
});

test('group references are bounded and malformed slices cannot introduce boundary ports', () => {
  const groups = Array.from({ length: 21 }, (_, index) => ({ id: 'p' + index, ...(index && { parent: 'p' + (index - 1) }) }));
  const nodes = [{ id: 'lane', kind: 'swimlane' }, ...groups.map(({ id }, index) => ({
    id: 'slice-' + id, kind: 'group', partitionGroup: id, parent: index ? 'slice-p' + (index - 1) : 'lane',
  }))];
  const depth = validateModel({ type: 'activity', swimlanes: ['lane'], partitionGroups: groups, nodes });
  assert.ok(depth.diagnostics.some(row => row.code === 'partition-group-depth' && row.path === 'partitionGroups.20'));
  const port = validateModel(changeNode('inspection', { ports: [{ id: 'entry', side: 'north' }] }));
  assert.ok(port.diagnostics.some(row => row.code === 'partition-group' && row.path === 'nodes.2.ports'));
});
