import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/communication.json', import.meta.url), 'utf8'));

test('Communication uses unmarked links as its builder default', async () => {
  const model = diagram('communication').object('desk').object('catalog').connect('desk', 'catalog').build();
  assert.equal(model.edges[0].kind, 'link');
  assert.match((await render(model)).svg, /data-kind="link" data-source-marker="none" data-target-marker="none"/);
});

test('Communication messages use their authored endpoint identities and sequence expressions', () => {
  assert.deepEqual(parseModel(example).edges, example.edges);
  assert.equal(validateModel({ ...example, type: 'object' }).ok, false);
});

for (const renderer of rendererNames) test(`numbered Communication messages in ${renderer}`, async () => {
  const { layout, svg } = await render(example, { renderer });
  for (const [index, { edge, labels }] of layout.edges.entries()) {
    assert.deepEqual(edge, example.edges[index]);
    assert.equal(labels[0].lines.join(' '), `${edge.sequence}: ${edge.label}`);
  }
  assert.equal((svg.match(/data-kind="message" data-source-marker="none" data-target-marker="open"/g) ?? []).length, example.edges.length);
});
