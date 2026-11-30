import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, renderText, validateModel } from '@inkstick/core';

test('graph note identities and folded, rectangular and hexagonal bodies survive both drawing styles', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/graph-notes.json', import.meta.url), 'utf8'));
  const model = parseModel(input);
  const rebuilt = diagram('class', { title: input.title, direction: input.direction })
    .class('Request', undefined, { attributes: input.nodes[0].attributes });
  for (const { id, label, noteShape, style } of input.nodes.slice(1)) rebuilt.note(id, label, { noteShape, style });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer });
    assert.deepEqual(layout.nodes.filter(item => item.node.kind === 'note').map(item => item.node.id),
      rebuilt.build().nodes.filter(node => node.kind === 'note').map(node => node.id));
    assert.deepEqual([...svg.matchAll(/data-kind="note" data-note-shape="([^"]+)"/g)].map(match => match[1]).sort(),
      ['folded', 'hexagon', 'rectangle']);
    assert.match(svg, /thirty days/);
    assert.match(svg, /#e9faf2/i);
    assert.equal(svg, (await render(model, { renderer })).svg);
  }
  for (const format of ['atxt', 'utxt']) {
    const { text } = await renderText(model, { format });
    for (const caption of ['Keep intake records', 'thirty days', 'Queue a daily audit.', 'All timestamps use UTC.'])
      assert.ok(text.includes(caption), caption);
  }
});

test('a note belongs to each graph vocabulary and only notes accept a note shape', async () => {
  for (const [type, umlVersion] of [['class', '1.4'], ['object', '2.5.1'], ['component', '1.5'], ['state', '2.5.1'], ['activity', '2.5.1']]) {
    const model = diagram(type, { umlVersion }).note('Guidance', 'Read the procedure', {
      link: { href: 'https://example.org/procedure' },
      style: { minimumWidth: 240 }, noteShape: 'hexagon',
    }).build();
    assert.deepEqual(model.edges, []);
    const { svg, layout } = await render(model);
    assert.match(svg, /href="https:\/\/example.org\/procedure"/);
    assert.ok(layout.nodes[0].width >= 240);
  }
  const invalid = validateModel({ type: 'class', nodes: [{ id: 'A', kind: 'class', noteShape: 'rectangle' }] });
  assert.ok(invalid.diagnostics.some(diagnostic => diagnostic.code === 'note-shape' && diagnostic.path === 'nodes.0.noteShape'));
});
