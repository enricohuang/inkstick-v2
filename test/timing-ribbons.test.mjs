import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, diagram, parseText, render, renderText, timingIntervals, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-ribbons.ink', import.meta.url), 'utf8');

test('concise and rectangle preserve declaration and own state encounter order', () => {
  const model = parseText(text('concise "Data bus" as bus', 'rectangle Track', '@6', 'bus is End',
    '@0', 'bus is Start', 'Track is First', '@3', 'Track is Second', '@10'));
  assert.deepEqual(model.tracks.map(({ mode, states }) => [mode, states]),
    [['concise', ['End', 'Start']], ['rectangle', ['First', 'Second']]]);
  assert.equal(model.tracks[0].initial, 'Start');
  assert.deepEqual(model.tracks[0].changes, [{ at: 6, state: 'End' }]);
});

test('both vector backends render pointed and rectangular state cells', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    assert.deepEqual(layout.tracks.map(track => track.ribbon.mode), ['concise', 'rectangle']);
    assert.match(svg, /data-timing-shape="concise"/);
    assert.match(svg, /data-timing-shape="rectangle"/);
    assert.match(svg, /data-state="Open valve"/);
    assert.match(svg, /data-state="Finished"[^>]*data-timing-terminal="true"/);
    assert.doesNotMatch(svg, /data-timing-trace=/);
  }
});

test('pre-time and terminal tiles have their own space while samples retain their times', async () => {
  const source = text('rectangle A', 'A is Before', '@2', 'A is Active', '@6', 'A is After');
  const model = parseText(source);
  assert.deepEqual(model.tracks[0].prelude, { state: 'Before' });
  assert.equal(timingValueAt(model.tracks[0], 6), 'After');
  assert.deepEqual(timingIntervals(model.tracks[0], 4, 2), [{ from: 2, to: 6, state: 'Active' }]);
  const { layout, svg } = await render(source);
  const [pre, span, terminal] = layout.tracks[0].ribbon.cells;
  assert.ok(pre.x + pre.width < layout.xOrigin);
  assert.equal(span.x, layout.xOrigin);
  assert.equal(terminal.x, layout.xOrigin + layout.plotWidth);
  assert.ok(terminal.x + terminal.width < layout.width);
  assert.match(svg, /data-timing-prelude="true"/);
});

test('gap spans use a dashed guide while hidden spans leave the band clear', async () => {
  const model = parseText(fixture);
  const { layout, svg } = await render(fixture);
  const track = model.tracks[0];
  assert.deepEqual(timingValueAt(track, 5), { kind: 'gap' });
  assert.deepEqual(timingValueAt(track, 7), { kind: 'hidden' });
  const cells = layout.tracks[0].ribbon.cells;
  assert.equal(cells[2].width, cells[3].width);
  assert.match(svg, /stroke-dasharray=/);
  assert.doesNotMatch(svg, /data-timing-span="(?:2|3)"[^>]*data-timing-shape="concise"/);
});

test('label fitting expands automatic ribbon width and compact mode retains a measurable band', async () => {
  const source = text('compact concise A', '@0', 'A is First', '@1', 'A is Long label', '@100');
  const { layout } = await render(source);
  assert.ok(layout.plotWidth > 680);
  assert.ok(layout.tracks[0].ribbon.height <= 40);
  const explicit = await render(source + '\nscale 5 as 20 pixels');
  assert.equal(explicit.layout.plotWidth, 400);
});

test('point messages and standalone notes attach to the nearest ribbon border', async () => {
  const { layout } = await render(fixture);
  const [bus, receiver] = layout.tracks;
  assert.equal(layout.messages[0].from.y, bus.center + bus.ribbon.height / 2);
  assert.equal(layout.messages[0].to.y, receiver.center - receiver.ribbon.height / 2);
  assert.equal(layout.notes[0].anchor.y, receiver.center + receiver.ribbon.height / 2);
});

test('snapshot cells preserve their full captions without creating a timed interval', async () => {
  const source = text('concise A', '@5', 'A is "Record remains visible"');
  const model = parseText(source);
  assert.equal(model.duration, 0);
  assert.deepEqual(timingIntervals(model.tracks[0], 0, 5), []);
  const { layout, svg } = await render(source);
  assert.ok(layout.plotWidth > 100);
  assert.match(svg, /data-timing-instant="5"/);
  const rendered = await renderText(source);
  assert.match(rendered.text, /Record remains visible/);
});

test('builder and source render the same ribbon carrier and unsupported catalogs stay located', async () => {
  const source = text('rectangle "Phase" as phase', '@0', 'phase is Waiting', '@2', 'phase is Ready', '@5');
  const input = diagram('timing', { duration: 5 }).signal({
    id: 'phase', label: 'Phase', mode: 'rectangle', states: ['Waiting', 'Ready'], initial: 'Waiting',
  }).change('phase', 2, 'Ready');
  assert.equal((await render(input)).svg, (await render(source)).svg);
  const compiled = compileText(text('diagram timing', 'concise A', '  A has First, Second'));
  assert.equal(compiled.ok, false);
  assert.equal(compiled.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(compiled.diagnostics[0].location, { line: 3, column: 3 });
  assert.equal(validate({ ...input.build(), tracks: [{ ...input.build().tracks[0], initial: 'invalid' }] }).ok, false);
});
