import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const sample = await readFile(new URL('../examples/description-rectangles-source.ink', import.meta.url), 'utf8');

test('description source gives alias, visible scope and link roles independent canonical fields', () => {
  const compiled = compileText(sample);
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.input.type, 'deployment');
  assert.deepEqual(compiled.input.nodes.map(({ id, kind, parent, descriptionShape }) => [id, kind, parent, descriptionShape]), [
    ['Station', 'group', undefined, 'rectangle'], ['Checklist', 'group', 'Station', 'card'],
    ['Clerk', 'group', 'Station', 'agent'], ['Board', 'group', undefined, 'frame'], ['Reminder', 'group', 'Board', 'label'],
  ]);
  assert.deepEqual(compiled.input.edges.map(({ from, to, kind, navigation, style }) => [from, to, kind, navigation, style]), [
    ['Station', 'Board', 'view-connection', 'target', undefined], ['Clerk', 'Checklist', 'view-connection', undefined, undefined],
  ]);
  assert.deepEqual(compiled.sourceMap['nodes.0.label'], { line: 2, column: 11 });
  assert.deepEqual(compiled.sourceMap['nodes.2.descriptionShape'], { line: 4, column: 3 });
});

test('a bare rectangle and a braced visual rectangle retain their respective shapes', () => {
  const bare = validate('rectangle "Incoming desk" as Desk');
  assert.ok(bare.ok);
  assert.equal(bare.diagram.type, 'deployment');
  assert.equal(bare.diagram.nodes[0].kind, 'group');
  assert.equal(bare.diagram.nodes[0].descriptionShape, undefined);
  const scoped = compileText('rectangle Desk {\n}');
  assert.ok(scoped.ok);
  assert.equal(scoped.input.type, 'class');
  assert.equal(scoped.input.nodes[0].descriptionShape, 'rectangle');
  assert.deepEqual(scoped.sourceMap['nodes.0.container'], { line: 1, column: 16 });
  const typed = compileText('usecase Verify\nrectangle Desk {\n  usecase Close\n}\nVerify --> Close');
  assert.ok(typed.ok);
  assert.equal(typed.input.type, 'use-case');
  assert.equal(typed.input.nodes[1].kind, 'system');
  assert.equal(typed.input.edges[0].kind, 'directed-association');
});

test('description groups keep a dotted route and a physical triangle', () => {
  const compiled = compileText('label Notice\nagent Clerk\nNotice <|.. Clerk : copied form');
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.edges[0], {
    from: 'Notice', to: 'Clerk', kind: 'view-connection', label: 'copied form',
    endNotation: { source: 'generalization' }, style: { line: 'dashed' },
    layout: { direction: 'down', priority: 'normal' },
  });
});

test('Timing context selects a rectangle signal from the shared keyword', () => {
  for (const suffix of ['\n@1', '\nQueue is Ready', '\nconcise Timeline']) {
    const result = compileText(`rectangle "Dispatch queue" as Queue${suffix}`);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.type, 'timing');
    assert.equal(result.input.tracks[0].mode, 'rectangle');
  }
  const alongside = compileText('card Queue\nrectangle QueueArea\nQueue --> QueueArea');
  assert.ok(alongside.ok);
  assert.equal(alongside.input.type, 'deployment');
});

test('non-nestable description bodies report the opening brace', () => {
  for (const shape of ['agent', 'label']) {
    const result = compileText(`  ${shape} Clerk {\n}`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'This description shape cannot contain elements.');
    assert.deepEqual(result.diagnostics[0].location, { line: 1, column: 15 });
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} renders all five compact description silhouettes`, async () => {
    const { svg } = await render(sample, { renderer });
    for (const shape of ['rectangle', 'frame', 'card', 'agent', 'label']) assert.ok(svg.includes(`data-description-shape="${shape}"`));
    assert.match(svg, /shift handoff/);
  });
}
