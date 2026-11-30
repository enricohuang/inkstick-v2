import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-workflow-action-shapes.ink', import.meta.url), 'utf8');

test('terminating-line shape suffixes create typed actions and ObjectFlows with located metadata', async () => {
  const result = compileText(sample);
  assert.ok(result.ok);
  const model = parseText(sample);
  const [send, payload, wait, file] = model.nodes.slice(1, -1);
  assert.deepEqual([send.actionType, payload.kind, payload.objectNodeNotation, wait.actionType, file.activityShape],
    ['send-signal', 'object-node', 'signal', 'accept-time-event', 'procedure']);
  assert.deepEqual(send.style, { background: 'palegreen' });
  assert.equal(payload.label, 'reply: DispatchReceipt');
  assert.deepEqual(model.edges.map(edge => edge.kind),
    ['control-flow', 'object-flow', 'object-flow', 'control-flow', 'control-flow']);
  assert.deepEqual(result.sourceMap['nodes.2.objectNodeNotation'], {
    line: 5, column: sample.split('\n')[4].indexOf('objectSignal') + 1,
  });
  assert.equal(model.viewRules.filter(rule => rule.area === 'stereotype').length, 4);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    for (const shape of ['send-signal', 'object-signal', 'time-event', 'procedure'])
      assert.ok(svg.includes(`data-activity-shape="${shape}"`));
    assert.ok(svg.includes('#98fb98'));
    assert.equal(svg.includes('«sendSignal»'), false);
  }
});

test('Flowchart captures the first known stencil and last color on the actual terminating line', () => {
  const source = [
    ':Produce a \n record; <<Manual>> <<AcCePtEvEnT>> <<output>> <<#red>> <<#Blue>>',
  ].join('\n');
  const result = compileText('diagram flowchart\n!include actions.ink', {
    sourceName: 'dispatch.ink', include: createMemoryIncludeResolver({ 'actions.ink': source }),
  });
  assert.ok(result.ok);
  const [node] = result.input.nodes;
  assert.equal(node.kind, 'process');
  assert.equal(node.label, 'Produce a\nrecord');
  assert.equal(node.stereotype, 'Manual');
  assert.equal(node.activityShape, 'accept-event');
  assert.equal(node.actionType, undefined);
  assert.deepEqual(node.style, { background: 'blue' });
  assert.equal(result.sourceMap['nodes.0.activityShape'].line, 2);
  assert.equal(result.sourceMap['nodes.0.activityShape'].file, 'actions.ink');

  const gradient = parseText('start\n:Track shipment; <<#red/blue>>');
  assert.deepEqual(gradient.nodes[1].style.background, {
    kind: 'linear-gradient', from: 'red', to: 'blue', direction: 'diagonal-down',
  });
  const invalid = compileText('start\n:Track shipment; <<#badColor>> <<#red>>');
  assert.equal(invalid.ok, false);
  assert.ok(invalid.diagnostics.some(diagnostic => diagnostic.code === 'text-unsupported'));

  const orphan = compileText('start\n<<output>>\n:Apply paint;');
  assert.equal(orphan.ok, false);
  assert.equal(orphan.diagnostics[0].code, 'text-syntax');
  assert.ok(orphan.diagnostics[0].hint.includes('action semicolon'));
});

test('forward jumps and a replaced backward slot use the winning ObjectNode incidence', () => {
  const program = [
    'start', 'repeat', ':Check order;', 'label retry', 'backward:Wait;', 'backward:pending: Order; <<ObjectSignal>>',
    'repeat while (Again?) is (yes) not (close)', ':Sign;', 'goto retry',
  ].join('\n');
  const model = parseText(program);
  const [anchor] = model.flowAnchors;
  const returned = model.nodes.find(node => node.id === anchor.before);
  assert.equal(returned.kind, 'object-node');
  assert.equal(returned.objectNodeNotation, 'signal');
  assert.equal(model.nodes.some(node => node.label === 'Wait'), false);
  const [jump] = model.flowJumps;
  assert.equal(model.edges.find(edge => edge.id === jump.edge).kind, 'object-flow');
  assert.ok(model.edges.filter(edge => edge.from === returned.id || edge.to === returned.id).every(edge => edge.kind === 'object-flow'));

  const early = parseText('start\n:Prepare pallet;\ngoto stash\nlabel stash\n:parcel: Order; <<object>>\nstop');
  assert.equal(early.edges.find(edge => edge.id === early.flowJumps[0].edge).kind, 'object-flow');
});
