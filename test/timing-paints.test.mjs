import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, parseText, render, timingIntervals } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-paints.ink', import.meta.url), 'utf8');
const compile = (mode, state) => compileText(text(mode + ' A', '@0', 'A is ' + state, '@8'));

test('the last supplied fill overrides earlier literal and qualified interval paints', () => {
  const result = compile('rectangle', 'On #lightblue;back:pink;back:gold');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.tracks[0].initialStyle, { background: '#ffd700' });
});

test('literal state colons, paint properties and annotation colons remain separate', () => {
  const result = compile('concise', '"On: hot" #back:pink;line:teal : check: pump');
  assert.equal(result.ok, true);
  assert.equal(result.input.tracks[0].initial, 'On: hot');
  assert.deepEqual(result.input.tracks[0].initialStyle, { background: '#ffc0cb', color: '#008080' });
  assert.deepEqual(result.input.notes, [{ track: 'A', at: 0, label: 'check: pump', shape: 'plain', position: 'top' }]);
});

test('a styled robust uncertainty consumes its fill and reports ignored line paint', () => {
  const result = compile('robust', '{Ready,Busy} #SlateGrey;line:red');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.tracks[0].initialStyle, { background: 'slategrey', fill: 'solid' });
  assert.match(result.diagnostics[0].message, /uncertainty bands consume the background/);
  for (const mode of ['robust', 'binary']) {
    const scalar = compile(mode, 'high #back:pink');
    assert.equal(scalar.ok, true);
    assert.equal(scalar.input.tracks[0].initialStyle, undefined);
    assert.equal(scalar.diagnostics[0].code, 'timing-paint-ignored');
  }
});

test('unknown qualified paint clears only that property and keeps earlier fill', () => {
  const result = compile('concise', 'On #pink;line:navy;line:unknownpaint');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.tracks[0].initialStyle, { background: 'pink' });
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 30 });
  const reset = compile('concise', 'On #pink;back:unknownpaint');
  assert.equal(reset.input.tracks[0].initialStyle, undefined);
});

test('malformed paint and ignored modifiers report token locations through includes', () => {
  const expanded = rows => compileText('!include drive.ink', {
    include: () => ({ id: 'drive.ink', source: text('concise A', '@0', ...rows, '@8') }),
  });
  const bad = expanded(['  A is On #back:#00ffff']);
  assert.equal(bad.ok, false);
  assert.deepEqual([bad.diagnostics[0].location.file, bad.diagnostics[0].location.line, bad.diagnostics[0].location.column], ['drive.ink', 3, 17]);
  const ignored = expanded(['  A is On #pink;line.dotted:teal;text:navy']);
  assert.equal(ignored.ok, true);
  assert.deepEqual(ignored.diagnostics.map(({ code, location }) => [code, location.file, location.line]), [
    ['timing-paint-ignored', 'drive.ink', 3], ['timing-paint-ignored', 'drive.ink', 3],
  ]);
});

test('the runnable example produces gradient edges and independent fills in both SVG backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const axes = Array.from(doc.getElementsByTagName('linearGradient')).map(axis => axis.toString());
    assert.ok(axes.some(axis => axis.includes('#000080') && axis.includes('#008080')));
    assert.match(svg, /stroke="url\(#/);
    assert.match(svg, /data-timing-ambiguous="Near,Far"/);
    assert.equal(layout.tracks[0].ribbon.cells[1].style.background, '#e0ffff');
  }
});

test('source, builder and JSON share the timing interval paint contract', async () => {
  const source = text('concise "Feed" as A', '@0', 'A is Ready', '@5', 'A is On #back:pink;line:teal', '@8');
  const style = { background: '#ffc0cb', color: '#008080' };
  const builder = diagram('timing', { duration: 8 }).signal({
    id: 'A', mode: 'concise', label: 'Feed', states: ['Ready', 'On'], initial: 'Ready',
  }).change('A', 5, 'On', style);
  const model = parseText(source);
  assert.deepEqual(model, builder.build());
  assert.deepEqual(timingIntervals(model.tracks[0], 8)[1].style, style);
  assert.equal((await render(source)).svg, (await render(builder)).svg);
});

test('explicit JSON line paint retains the transition and patterned cells honor the seed', async () => {
  const track = diagram('timing', { duration: 8 }).signal({
    id: 'A', mode: 'robust', states: ['Off', 'On'], initial: 'Off',
  }).change('A', 5, 'On', { color: 'teal', dash: [2, 4], background: 'pink' });
  const { layout, svg } = await render(track);
  const drawn = layout.tracks[0].traces[1].points;
  assert.equal(drawn[0].x, drawn[1].x);
  assert.notEqual(drawn[0].y, drawn[1].y);
  assert.match(svg, /stroke="#008080".*stroke-dasharray="2 4"/);
  const model = parseText(fixture);
  model.tracks[0].changes[0].style.fill = 'hachure';
  assert.equal((await render(model)).svg, (await render(model)).svg);
  assert.notEqual((await render(model)).svg, (await render({ ...model, seed: 91 })).svg);
});
