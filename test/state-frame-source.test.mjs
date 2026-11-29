import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/state-frame-source.ink', import.meta.url), 'utf8');
const model = JSON.parse(await readFile(new URL('../examples/state-description-panes.json', import.meta.url), 'utf8'));

test('local State frames and the pane directive compile to the canonical JSON example', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(parseDiagram(source), parseDiagram(model));
  assert.deepEqual(result.sourceMap.stateDescription, { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.0.descriptionShape'], { line: 3, column: 1 });
  assert.deepEqual(result.sourceMap['edges.0.kind'], { line: 8, column: 3 });
  const packet = exportXmi(source);
  assert.deepEqual([packet.stateCount, packet.commentCount, packet.transitionCount], [2, 1, 1]);
});

test('the latest State pane directive keeps its location and Class ignores the view policy', () => {
  const state = compileText('state Review {\n  hide empty description\n  state Waiting\n}\n  show empty description');
  assert.ok(state.ok, JSON.stringify(state.diagnostics));
  assert.equal(state.input.stateDescription, 'always');
  assert.deepEqual(state.sourceMap.stateDescription, { line: 5, column: 3 });
  const classView = compileText('class Receipt\nhide empty description');
  assert.ok(classView.ok);
  assert.equal(classView.input.stateDescription, undefined);
  assert.deepEqual(classView.diagnostics.map(row => [row.code, row.location]), [
    ['text-state-description-noop', { line: 2, column: 1 }],
  ]);
  const invalid = compileText('state Review\nhide empty description extra');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].message, 'Unexpected text after a State description command.');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 2, column: 23 });
});

test('State frame brace rules locate missing and inline bodies', () => {
  const inline = compileText('state Review\n  frame Intake {}');
  assert.equal(inline.ok, false);
  assert.equal(inline.diagnostics[0].message, 'State source frames require separate brace lines.');
  assert.deepEqual(inline.diagnostics[0].location, { line: 2, column: 16 });
  const missing = compileText('state Review\n  frame "Receipt intake" as Desk');
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].message, 'A State frame declaration requires a brace body.');
  assert.deepEqual(missing.diagnostics[0].location, { line: 2, column: 29 });
  const explicit = compileText('diagram state\nstate Review\n  frame Intake {}');
  assert.ok(explicit.ok);
  assert.equal(explicit.input.nodes[1].container, true);
  assert.deepEqual(explicit.sourceMap['nodes.1.container'], { line: 3, column: 16 });
});

test('a frame connection keeps the authored ends and guard-like caption as drawing data', () => {
  const header = 'frame Intake {\n  state Ready\n}\nstate Review\n';
  const result = compileText(header + 'Intake <-- Review : card routing [visible]');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges, [{
    from: 'Intake', to: 'Review', kind: 'view-connection', label: 'card routing [visible]', navigation: 'source',
    layout: { direction: 'down', priority: 'normal' },
  }]);
  assert.equal(exportXmi(result.input).transitionCount, 0);
  const unheaded = compileText(header + 'Intake -- Review');
  assert.equal(unheaded.ok, false);
  assert.equal(unheaded.diagnostics[0].message, 'State transitions require a directed arrow.');
  const dotted = compileText(header + 'Intake ..> Review');
  assert.equal(dotted.ok, false);
  assert.equal(dotted.diagnostics[0].message, 'State annotation and data connections use the directed solid-arrow grammar.');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the native State frame and only the populated description`, async () => {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /data-description-shape="frame"/);
    assert.match(svg, /data-state-description="review"/);
    assert.doesNotMatch(svg, /data-state-description="queued"/);
  });
}
