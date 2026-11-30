import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-repeat-review.ink', import.meta.url), 'utf8');

test('repeat entry, condition, directed return and separate exit retain their source captions', async () => {
  const compilation = compileText(example);
  assert.ok(compilation.ok);
  const model = parseText(example);
  const entry = model.nodes.find(node => node.label === 'Load audit entries');
  const condition = model.nodes.find(node => node.label === 'Differences remain?');
  const outgoing = model.edges.filter(edge => edge.from === condition.id);
  assert.equal(entry.kind, 'action');
  assert.deepEqual(outgoing.map(edge => [edge.to, edge.guard, edge.guardDisplay, edge.label]), [
    [entry.id, 'review again', 'plain', 'Recheck the record;'],
    [model.nodes.find(node => node.label === 'Close reconciliation').id, 'reconciled', 'plain', undefined],
  ]);
  const index = model.edges.indexOf(outgoing[0]);
  assert.deepEqual(compilation.sourceMap[`edges.${index}.label`],
    { line: 6, column: example.split('\n')[5].indexOf('Recheck') + 1 });
  assert.equal(condition.outgoingLabel, undefined);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const output = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(output.svg).model, model);
    assert.match(output.svg, /Recheck the record;/);
    assert.match(output.svg, /reconciled/);
    assert.ok(output.layout.edges.every(edge => edge.points.length >= 2));
  }
});

test('early repeat exits share a merge and an unconnected false cue stays measured at EOF', async () => {
  const bounded = parseText([
    'diagram flowchart', 'start', 'repeat', 'if (Broken seal?) then (yes)', ':Set aside;', 'break',
    'else (no)', ':Scan;', 'endif', 'repeat while (More parcels?)', ':File receipt;', 'stop',
  ].join('\n'));
  const byLabel = value => bounded.nodes.find(node => node.label === value);
  const broken = byLabel('Set aside');
  const condition = byLabel('More parcels?');
  const exit = bounded.edges.find(edge => edge.from === condition.id && edge.guard === 'false');
  assert.ok(bounded.edges.some(edge => edge.from === broken.id && edge.to === exit.to));
  assert.ok(bounded.edges.some(edge => edge.from === exit.to && edge.to === byLabel('File receipt').id));
  assert.equal(exit.guardDisplay, 'hidden');

  const source = 'start\nrepeat\n:Review;\nrepeat while (More?) is (yes) not (Ready to sign) -> Retry;;';
  const model = parseText(source);
  const cue = model.nodes.find(node => node.label === 'More?');
  assert.equal(cue.outgoingLabel, 'Ready to sign');
  assert.equal(model.edges.find(edge => edge.from === cue.id).label, 'Retry;;');
  assert.equal((await render(source)).layout.annotations[0].node, cue.id);
});

test('repeat grammar keeps a multiline entry, a literal empty return and actionable malformed groups', () => {
  const opened = parseText('start\n  repeat:Open dispatch\n    audit;\n:Compare;\nrepeat while (More?) ->');
  assert.equal(opened.nodes[1].label, 'Open dispatch\naudit');
  assert.equal(opened.edges.at(-1).label, '');
  const bad = compileText('start\nrepeat\n:Cue;\n  repeat while (More?) is yes');
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(bad.diagnostics[0].expected, ['(']);
  assert.deepEqual(bad.diagnostics[0].location, { line: 4, column: 27 });
});
