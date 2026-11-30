import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-compact-dotted-relationships.ink', import.meta.url), 'utf8');

test('bare dotted rows create shared dashed associations with measured directions', async () => {
  const model = parseText(example);
  assert.equal(model.type, 'class');
  assert.deepEqual(model.edges.map(({from,to,kind,style,layout,label}) => [from,to,kind,style.line,layout.direction,label]), [
    ['Parcel','Manifest','association','dashed','right','checks its seal'],
    ['Manifest','Archive','association','dashed','down','records inspection'],
  ]);
  for (const renderer of ['inkstick','excalidraw']) {
    const { svg } = await render(model, { renderer });
    assert.ok(svg.includes('stroke-dasharray'));
    assert.ok(svg.includes('checks its seal'));
    assert.ok(svg.includes('records inspection'));
  }
});

test('shaft whitespace and a member colon keep the intended qualified endpoint', () => {
  const finalDot = parseText('Fleet.Intake.Parcel');
  assert.equal(finalDot.nodes.find(node => node.id === 'Intake').parent, 'Fleet');
  assert.deepEqual(finalDot.edges.map(({from,to}) => [from,to]), [['Intake','Parcel']]);

  const earlierDot = parseText('Fleet .Intake.Parcel');
  assert.equal(earlierDot.nodes.find(node => node.id === 'Parcel').parent, 'Intake');
  assert.deepEqual(earlierDot.edges.map(({from,to}) => [from,to]), [['Fleet','Parcel']]);
  assert.deepEqual(earlierDot.nodes.map(node => node.id), ['Fleet','Intake','Parcel']);

  const member = parseText('Fleet.Intake : seal');
  assert.equal(member.nodes[1].parent, 'Fleet');
  assert.deepEqual(member.nodes[1].attributes, [{ name: 'seal' }]);
  assert.deepEqual(member.edges, []);
});

test('include origins retain the shaft column and active Activity controls list rows', () => {
  const result = compileText('!include relationships.ink', {
    sourceName: 'shipping.ink',
    include: createMemoryIncludeResolver({ 'relationships.ink': '  Parcel.Manifest: inspects' }),
  });
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['edges.0.layout'], {
    line: 1, column: 9, file: 'relationships.ink', expansionTrace: [{ line: 1, column: 1, file: 'shipping.ink' }],
  });
  assert.equal(parseText('-Parcel.Manifest').type, 'class');
  const qualified = parseText('-Parcel.-Manifest');
  assert.deepEqual(qualified.nodes[1].qualifiedName, ['-Parcel','-Manifest']);
  assert.deepEqual(qualified.edges, []);
  assert.equal(parseText('-Parcel..Manifest').nodes[0].label, 'Parcel..Manifest');
  assert.equal(parseText('-Parcel.Manifest\n:Seal;').nodes[0].label, 'Parcel.Manifest');
});

test('a tight direction claims its own characters before dotted namespace resolution', () => {
  const tight = compileText('Anchor .leftGate.Item');
  assert.ok(tight.ok);
  assert.deepEqual(tight.input.edges.map(({ from, to, layout }) => [from, to, layout.direction]),
    [['Anchor', 'Item', 'left']]);
  assert.deepEqual(tight.input.nodes.find(node => node.id === 'Item').qualifiedName, ['Gate', 'Item']);
  assert.equal(tight.diagnostics[0].code, 'text-compact-direction');

  const spaced = compileText('Anchor . LeftGate.Item');
  assert.ok(spaced.ok);
  assert.deepEqual(spaced.input.edges.map(({ from, to, layout }) => [from, to, layout.direction]),
    [['Anchor', 'Item', 'right']]);
  assert.deepEqual(spaced.input.nodes.find(node => node.id === 'Item').qualifiedName, ['LeftGate', 'Item']);
  assert.deepEqual(spaced.diagnostics, []);
});
