import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText, parseText, preprocessText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-display-rows.ink', import.meta.url), 'utf8');
const expand = (source) => {
  const result = preprocessText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('display controls are single scalars in preprocessing expressions', () => {
  assert.equal(expand('%strlen(%n()) %strlen(%newline()) %ord(%n()) %ord(%backslash())'), '1 1 57600 57616');
  assert.equal(expand('%n()%newline()%backslash()').length, 3);
  assert.notEqual(expand('%n()'), expand('%breakline()'));
});

test('a display break retains the message statement and the origin of its second caption row', () => {
  const source = 'A -> B: First%n()Second';
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.events.length, 1);
  assert.equal(result.input.events[0].label, 'First\nSecond');
  assert.deepEqual(result.sourceMap['events.0.label.$display.1'], { line: 1, column: source.indexOf('Second') + 1 });
});

test('aliased participant captions retain identity and decode quote, newline, and literal backslash', () => {
  const source = ['participant "East%newline()Gate" as Here', 'Here -> Else: Raw%backslash()nWrite\\nNext'].join('\n');
  const result = parseText(source);
  assert.equal(result.participants[0].id, 'Here');
  assert.equal(result.participants[0].label, 'East\nGate');
  assert.equal(result.events[0].from, 'Here');
  assert.equal(result.events[0].label, 'Raw\\nWrite\nNext');
});

test('interaction guards and logical page titles use the same Unicode display rows', () => {
  const input = ['alt First%n()choice', 'A -> B: Try', 'else If%newline()missing',
    'B --> A: Wait', 'end', 'newpage Second%n()sheet', 'B -> A: Continue'].join('\n');
  const model = parseText(input);
  assert.deepEqual(model.events[0].operands.map(operand => operand.guard), ['First\nchoice', 'If\nmissing']);
  assert.deepEqual(model.events[1], { type: 'page-break', title: 'Second\nsheet' });
});

test('inline references preserve passive captions and their physical column origins', () => {
  const source = 'participant Dock\nref over Dock: Read%n()receipt';
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.events, [{ type: 'reference', over: ['Dock'], label: 'Read\nreceipt' }]);
  assert.deepEqual(result.sourceMap['events.0.label.$display.1'], { line: 2, column: source.split('\n')[1].indexOf('receipt') + 1 });
});

test('the shared display reader preserves association endpoint and Timing track identities', () => {
  const graph = parseText('class A\nclass B\nA "x%n()y"/owner --> B');
  assert.deepEqual(graph.edges[0].sourceEndLabels, { primary: 'x\ny', secondary: 'owner' });
  assert.deepEqual([graph.edges[0].from, graph.edges[0].to], ['A', 'B']);
  const timing = parseText('concise "East%n()Gate" as track\n@0\ntrack is Active');
  assert.deepEqual([timing.tracks[0].id, timing.tracks[0].label], ['track', 'East\nGate']);
});

test('both rendering backends draw measured caption rows from the runnable source', async () => {
  const model = parseText(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(sample, { renderer });
    assert.equal(image.svg, (await render(model, { renderer })).svg);
    for (const line of ['Inspect seal', 'Read batch 41', 'Audit', 'trail'])
      assert.ok(image.svg.includes('>' + line + '</text>'));
    assert.doesNotMatch(image.svg, /[\ue100\ue110]/);
  }
});

test('the CLI compiles a document containing generated display rows', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const model = execFileSync(process.execPath, [cli, 'compile', '-'], { input: sample });
  assert.deepEqual(JSON.parse(model), parseText(sample));
});
