import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, getRenderingBackend, parseText, render, renderPages } from '@inkstick/core';
import { frameCaptionBoxes } from '../dist/render/sequence-frames.js';

const sample = await readFile(new URL('../examples/sequence-guard-alignment.ink', import.meta.url), 'utf8');
const style = alignment => ({ text: { alignment } });
const xmlLabels = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));

test('each operand gets the final alignment control with its original source location', () => {
  const lines = ['alt First%right_align()Second%left_align()Third', 'A -> B: Work',
    'else Reverse%right_align()branch', 'B --> A: Wait', 'end'];
  const result = compileText(lines.join('\n'));
  assert.deepEqual(result.input.events[0].operands.map(({ guard, style }) => [guard, style]), [
    ['First\rSecond\nThird', style('left')], ['Reverse\rbranch', style('right')],
  ]);
  assert.deepEqual(result.sourceMap['events.0.operands.0.style.text.alignment'],
    { line: 1, column: lines[0].indexOf('%left_align') + 1 });
  assert.deepEqual(result.sourceMap['events.0.operands.1.style.text.alignment'],
    { line: 3, column: lines[2].indexOf('%right_align') + 1 });
});

test('literal backslashes preserve opaque guard text and active legacy controls share the typed style', () => {
  const raw = parseText('opt Prior%backslash()rNext\nA -> B: Work\nend').events[0].operands[0];
  const active = parseText('opt Prior\\rNext\nA -> B: Work\nend').events[0].operands[0];
  assert.equal(raw.guard, 'Prior\\rNext');
  assert.equal(raw.style, undefined);
  assert.equal(active.guard, 'Prior\rNext');
  assert.deepEqual(active.style, style('right'));
});

test('inline references and page titles use the control as a row break', () => {
  const model = parseText('participant A\nref over A: Main%right_align()Trace\nnewpage Second%left_align()View\nA -> B: Send');
  assert.deepEqual(model.events[0], { type: 'reference', over: ['A'], label: 'Main\rTrace' });
  assert.deepEqual(model.events[1], { type: 'page-break', title: 'Second\nView' });
});

test('the runnable source and builder share the same guard styles and passive reference', async () => {
  const model = parseText(sample);
  const builder = diagram('sequence', { title: model.title });
  for (const p of model.participants) builder.participant(p.id, p.id);
  builder.fragment('alt', model.events[0].operands.map(operand => ({
    guard: operand.guard, style: operand.style, build(events) {
      for (const row of operand.events) events.message(row.from, row.to, row.label, { kind: row.kind });
    },
  })));
  builder.reference(model.events[1].over, model.events[1].label);
  const built = builder.build();
  assert.deepEqual({ ...built, participants: built.participants.map(({ label, ...p }) => p) }, model);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(sample, { renderer })).svg, (await render(model, { renderer })).svg);
  }
});

test('both backends paint guard rows and reserve the same measured exclusion edges', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(sample, { renderer });
    const frame = layout.frames[0];
    assert.deepEqual(frame.guards.map(row => row.alignment), ['right', 'left']);
    const labels = xmlLabels(svg);
    for (const [index, anchor] of [[0, 'end'], [1, 'start']]) {
      const guard = frame.guards[index];
      const rows = labels.filter(node => guard.lines.includes(node.textContent));
      assert.equal(rows.length, guard.lines.length);
      assert.ok(rows.every(node => node.getAttribute('text-anchor') === anchor));
      assert.equal(new Set(rows.map(node => node.getAttribute('x'))).size, 1);
      const text = getRenderingBackend(renderer).text;
      const boxes = frameCaptionBoxes(frame, text).filter(box => box.y >= guard.y + 6 &&
        box.y < guard.y + 6 + guard.lines.length * 26);
      const edges = boxes.map(box => anchor === 'end' ? box.x + box.width - 4 : box.x + 4);
      assert.equal(edges.length, guard.lines.length);
      const x = Number(rows[0].getAttribute('x'));
      for (const edge of edges) assert.ok(Math.abs(edge - x) < 1e-8);
    }
  }
});

test('each selected page retains the caption alignment of the guards on that page', async () => {
  const source = ['opt Plan%right_align()A', 'A -> B: Start', 'end', 'newpage Next',
    'opt Check%left_align()B', 'A -> B: Repeat', 'end'].join('\n');
  const pages = await renderPages(source);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages.map(page => page.layout.frames[0].guards[0].alignment), ['right', 'left']);
});

test('CLI compile emits the same canonical guard styles', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const bytes = execFileSync(process.execPath, [cli, 'compile', '-'], { input: sample });
  assert.deepEqual(JSON.parse(bytes), parseText(sample));
});
