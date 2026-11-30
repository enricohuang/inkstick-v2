import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-spanning-workflow-partitions.ink', import.meta.url), 'utf8');

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} draws the source's shared nested partitions and cross-lane flow`, async () => {
    const model = parseText(example);
    const [outer, inner] = model.partitionGroups;
    assert.equal(inner.parent, outer.id);
    const byId = new Map(model.nodes.map(node => [node.id, node]));
    const local = label => model.nodes.find(node => node.label === label);
    const atIntake = local('Read the arriving record');
    const atDispatch = local('Verify the dispatch copy');
    const again = local('Confirm the seal number');
    assert.equal(again.parent, atIntake.parent);
    assert.notEqual(atDispatch.parent, atIntake.parent);
    assert.equal(byId.get(atDispatch.parent).partitionGroup, inner.id);
    assert.equal(byId.get(byId.get(atDispatch.parent).parent).partitionGroup, outer.id);
    assert.ok(model.edges.some(edge => edge.from === atIntake.id && edge.to === atDispatch.id));
    const { layout, svg } = await render(example, { renderer, metadata: true });
    const slices = layout.nodes.filter(node => node.node.partitionGroup === inner.id);
    assert.equal(slices[0].y, slices[1].y);
    assert.equal(slices[0].height, slices[1].height);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  });
}

test('lane switches materialize a slice on demand, including during implicit closures', () => {
  const one = parseText('|a|\nstart\npartition Review {\n:Inspect;\n|b|\n}\n:File;\nstop');
  const [scope] = one.partitionGroups;
  assert.equal(one.nodes.filter(node => node.partitionGroup === scope.id).length, 1);
  const implicit = compileText('|a|\nstart\npartition Review {\nif (Ready?) then\n:Inspect;\n|b|\n:Send;');
  assert.ok(implicit.ok);
  assert.ok(implicit.diagnostics.some(issue => issue.code === 'text-implicit-close'));
  const merge = implicit.input.nodes.find(node => node.kind === 'merge');
  const parent = implicit.input.nodes.find(node => node.id === merge.parent);
  assert.equal(parent.partitionGroup, implicit.input.partitionGroups[0].id);
  assert.equal(parent.parent, implicit.input.swimlanes[1]);
});

test('cloned slice styling and newly authored connector locations retain their original lines', () => {
  const source = compileText('|a|\nstart\n!include partition.ink\nstop', {
    sourceName: 'work.ink', include: createMemoryIncludeResolver({
      'partition.ink': 'partition Review #LightBlue {\n:Inspect;\n|b|\n  #9:(A)\n}',
    }),
  });
  assert.ok(source.ok);
  const scopes = source.input.nodes.flatMap((node, index) => node.partitionGroup ? [index] : []);
  assert.equal(scopes.length, 2);
  const [first, second] = scopes.map(index => source.sourceMap[`nodes.${index}.style.background`]);
  assert.deepEqual(first, second);
  assert.equal(first.line, 1);
  const connector = source.input.nodes.findIndex(node => node.kind === 'flow-connector');
  assert.deepEqual(source.sourceMap[`nodes.${connector}.label`], {
    line: 4, column: 7, file: 'partition.ink', expansionTrace: [{ line: 3, column: 1, file: 'work.ink' }],
  });
});
