import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-icon-workflow-action.ink', import.meta.url), 'utf8');
const numberOfIcons = svg => [...svg.matchAll(/data-activity-shape="icon"/g)].length;

test('a lone tight icon suffix uses the rich caption as the visible action', async () => {
  const input = compileText(sample);
  assert.ok(input.ok);
  const model = parseText(sample);
  const icon = model.nodes.find(node => node.activityShape === 'icon');
  assert.equal(icon.label, '<size:32><&check>');
  assert.equal(icon.stereotype, 'icon');
  assert.deepEqual(input.sourceMap['nodes.2.activityShape'],
    { line: 5, column: sample.split('\n')[4].indexOf('icon') + 1 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(sample, { renderer, metadata: true });
    assert.equal(numberOfIcons(svg), 1);
    assert.ok(svg.includes('data-icon="check"'));
    assert.equal(layout.edges.filter(({ edge }) => edge.from === icon.id || edge.to === icon.id).length, 2);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('spaced or mixed icon groups keep ordinary paint and named shape precedence', () => {
  const samples = [
    [':Ready; <<ICON>>', 'icon'],
    [':Ready; << icon >>', undefined],
    [':Ready; <<icon>> <<icon>>', undefined],
    [':Ready; <<icon>> <<audit>>', undefined],
    [':Ready; <<icon>> <<#pink>>', undefined],
    [':Ready; <<icon>> <<output>>', 'output'],
    [':Ready <<icon>>;', undefined],
  ];
  for (const [written, shape] of samples) {
    const model = parseText('diagram flowchart\n' + written + '\nstop');
    assert.equal(model.nodes[0].activityShape, shape, written);
    if (written.includes('#pink')) assert.equal(model.nodes[0].style.background, 'pink');
    if (written === ':Ready <<icon>>;') assert.equal(model.nodes[0].label, 'Ready «icon»');
  }
});

test('icon presentation follows backward replacement without introducing a new vertex', () => {
  const source = [
    'start', 'while (Still pending?)', ':Check queue;', 'label return_here', 'backward:Review again;',
    'backward:<&reload>; <<icon>>', 'endwhile (ready)', ':Sign;', 'goto return_here',
  ].join('\n');
  const model = parseText(source);
  const target = model.nodes.find(node => node.id === model.flowAnchors[0].before);
  assert.equal(target.activityShape, 'icon');
  assert.equal(target.label, '<&reload>');
  assert.ok(model.edges.some(edge => edge.id === model.flowJumps[0].edge && edge.to === target.id));
  assert.equal(model.nodes.some(node => node.label === 'Review again'), false);
});
