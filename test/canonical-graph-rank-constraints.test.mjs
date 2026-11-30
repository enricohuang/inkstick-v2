import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/canonical-graph-rank-constraints.json', import.meta.url)));
const boxes = ({ layout }) => layout.nodes.map(({node,x,y,width,height}) => [node.id,x,y,width,height]);

test('ordinary return arrows retain the same ranks and measured contacts across graph providers', async () => {
  for (const engine of ['elk','graphviz']) for (const renderer of ['inkstick','excalidraw']) {
    const input = {...fixture, layoutOptions: {engine} };
    const measured = await render(input, { renderer, metadata: true });
    const control = await render({...input, edges: input.edges.slice(0, 2)}, { renderer });
    assert.deepEqual(boxes(measured), boxes(control));
    const returned = measured.layout.edges[2];
    assert.deepEqual([returned.edge.from, returned.edge.to, returned.edge.rankConstraint], ['Archive','Receive',false]);
    assert.equal(returned.labels[0].lines[0], 'request revision');
    assert.ok(returned.points.length >= 2 && returned.points.every((point,index) => !index ||
      point.x === returned.points[index-1].x || point.y === returned.points[index-1].y));
    assert.equal(extractDiagramMetadata(measured.svg).model.edges[2].rankConstraint, false);
    assert.ok(measured.svg.includes('data-edge="Return"'));
    assert.equal(measured.svg.includes('data-edge="GuideOne"'), false);
  }
});

test('unranked State transitions take no part in Region ordering', async () => {
  const input = diagram('state').state('Owner', 'Owner', {regionLayout:'stacked'})
    .region('First','First',{parent:'Owner'}).region('Second','Second',{parent:'Owner'})
    .state('Receive','Receive',{parent:'First'}).state('Review','Review',{parent:'First'})
    .state('Archive','Archive',{parent:'First'}).state('Other','Other',{parent:'Second'})
    .connect('Receive','Review','transition').connect('Review','Archive','transition')
    .connect('Archive','Receive','transition',{rankConstraint:false,trigger:'again'}).build();
  const actual = await render(input);
  const control = await render({...input,edges:input.edges.slice(0,2)});
  assert.deepEqual(boxes(actual), boxes(control));
  assert.equal(actual.layout.edges.at(-1).edge.rankConstraint,false);
  assert.match(actual.svg,/again/);
});

test('a long unranked edge keeps its length instruction as authored data', async () => {
  const input = {...fixture, edges: fixture.edges.map(edge => edge.id === 'Return'
    ? {...edge,layout:{direction:'left',length:7}} : edge)};
  const compared = await render(input);
  const normal = await render(fixture);
  assert.deepEqual(boxes(compared),boxes(normal));
  assert.deepEqual(compared.layout.edges[2].edge.layout,{direction:'left',length:7});
});
