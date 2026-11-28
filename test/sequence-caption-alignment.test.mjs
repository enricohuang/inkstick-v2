import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-caption-alignment.ink', import.meta.url), 'utf8');
const nodes = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
const side = (value) => ({ text: { alignment: value } });

test('the last inline control determines the message caption style and preserves its physical source span', () => {
  const source = 'A -> B: First%right_align()Second%left_align()Third';
  const parsed = compileText(source);
  assert.equal(parsed.input.events[0].label, 'First\rSecond\nThird');
  assert.deepEqual(parsed.input.events[0].style, side('left'));
  assert.equal(parsed.sourceMap['events.0.style.text.alignment'].column, source.indexOf('%left_align') + 1);
});

test('actor, participant, and message identities remain independent of caption row alignment', () => {
  const model = parseText(sample);
  assert.deepEqual(model.participants.map(({ id, kind, style }) => [id, kind, style]), [
    ['Desk', 'actor', side('right')], ['Control', 'participant', side('left')],
  ]);
  assert.deepEqual(model.events.map(({ from, to, kind, style }) => [from, to, kind, style]), [
    ['Desk', 'Control', 'sync', side('right')], ['Control', 'Desk', 'reply', side('left')],
  ]);
});

test('aligned captions keep reverse-message arrow ends and the dashed async notation', () => {
  const result = compileText('participant A\nparticipant B\nA<<--B: Main\\rNext');
  assert.deepEqual(result.input.events[0], {
    type: 'message', from: 'B', to: 'A', kind: 'async', notation: { line: 'dashed' },
    label: 'Main\rNext', style: side('right'),
  });
});

test('the first alignment survives redeclaration and escaped backslashes remain literal', () => {
  const source = 'participant "North%right_align()Gate" as A\nparticipant "Next%backslash()rGate" as A\nA->B: Test';
  const result = compileText(source);
  assert.equal(result.input.participants[0].label, 'North\rGate');
  assert.deepEqual(result.input.participants[0].style, side('right'));
  assert.equal(result.sourceMap['participants.0.style.text.alignment'].line, 1);
  const literal = parseText('participant "Next%backslash()rGate" as A\nA -> B: Test').participants[0];
  assert.equal(literal.label, 'Next\\rGate');
  assert.equal(literal.style, undefined);
});

test('left and right rows share a measured edge in both drawing backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(sample, { renderer });
    const labels = nodes(image.svg);
    for (const [side, names] of [
      ['end', ['Reconcile request', '42']], ['start', ['Queue remains ready', 'Noted']],
    ]) {
      const rows = labels.filter(node => names.includes(node.textContent));
      assert.deepEqual(rows.map(node => node.textContent), names);
      assert.ok(rows.every(node => node.getAttribute('text-anchor') === side));
      assert.equal(new Set(rows.map(node => node.getAttribute('x'))).size, 1);
    }
    for (const label of ['Review team', 'Desk']) {
      const matching = labels.filter(node => node.textContent === label);
      assert.ok(matching.length >= 2);
      assert.ok(matching.every(node => node.getAttribute('text-anchor') === 'end'));
    }
  }
});

test('the builder and canonical JSON reproduce the runnable source through both backends', async () => {
  const model = parseText(sample);
  const author = diagram('sequence', { title: model.title });
  for (const { id, label, ...options } of model.participants) author.participant(id, label, options);
  for (const { from, to, label, type, ...options } of model.events) author.message(from, to, label, options);
  assert.deepEqual(author.build(), model);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const front = await render(sample, { renderer });
    assert.equal(front.svg, (await render(author, { renderer })).svg);
  }
});

test('alignment leaves the lifeline columns and the message rows at the same coordinates', async () => {
  const model = parseText(sample);
  const centered = structuredClone(model);
  for (const row of [...centered.participants, ...centered.events]) delete row.style;
  for (const renderer of ['inkstick', 'excalidraw']) {
    const before = (await render(centered, { renderer })).layout;
    const after = (await render(model, { renderer })).layout;
    assert.deepEqual(after.lifelines.map(life => [life.x, life.start, life.end]),
      before.lifelines.map(life => [life.x, life.start, life.end]));
    assert.deepEqual(after.rows.map(row => row.y), before.rows.map(row => row.y));
  }
});

test('CLI compilation preserves Sequence caption alignment fields', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const bytes = execFileSync(process.execPath, [cli, 'compile', '-'], { input: sample });
  assert.deepEqual(JSON.parse(bytes), parseText(sample));
});
