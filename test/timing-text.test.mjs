import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, diagram, parseDocumentSet, parseText, render, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-categorical.ink', import.meta.url), 'utf8');

test('quoted robust tracks infer state rows from the normalized time order', () => {
  const source = text('robust "Boiler status" as boiler', '@12.5', 'boiler is "On line"', '@-2.5', 'boiler is Idle', '@15');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.startTime, -2.5);
  assert.equal(result.input.duration, 17.5);
  assert.deepEqual(result.input.tracks, [
    { id: 'boiler', mode: 'robust', label: 'Boiler status', states: ['On line', 'Idle'], initial: 'Idle', changes: [{ at: 12.5, state: 'On line' }] },
  ]);
  assert.deepEqual(result.sourceMap.startTime, { line: 4, column: 1 });
  assert.deepEqual(result.sourceMap['tracks.0.changes.0.at'], { line: 3, column: 1 });
});

test('first assignment at a timestamp wins and reports the discarded physical line', () => {
  const source = text('robust Gate', '@4', 'Gate is armed', '  Gate is ignored', '@9');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.tracks[0].initial, 'armed');
  assert.deepEqual(result.input.tracks[0].states, ['armed']);
  assert.equal(result.diagnostics[0].code, 'timing-duplicate');
  assert.deepEqual(result.diagnostics[0].location, { line: 4, column: 3 });
});

test('the display prelude ends before the window and leaves the first sample independent', async () => {
  const diagram = parseText(fixture);
  assert.equal(diagram.type, 'timing');
  assert.equal(diagram.startTime, -2.5);
  assert.equal(diagram.duration, 10.5);
  assert.equal(timingValueAt(diagram.tracks[0], -2.5), 'Running');
  assert.deepEqual(diagram.tracks[0].prelude, { state: 'Idle' });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(diagram, { renderer });
    const [before, end] = layout.tracks[0].prelude.points;
    assert.ok(layout.stateLabelX < before.x && before.x < end.x && end.x < layout.xOrigin);
    assert.equal(before.y, layout.tracks[0].stateY.Idle);
    assert.equal(layout.tracks[0].points[0].y, layout.tracks[0].stateY.Running);
    assert.equal([...svg.matchAll(/data-timing-prelude="true"/g)].length, 2);
  }
});

test('explicit catalogs keep their row order and quote aliases retain display origins', () => {
  const source = text('robust "Fan" as fan', 'fan has Still, Fast', 'fan has "__Slow__" as Slow', '@2', 'fan is Slow', '@5', 'fan is Fast');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.textFormat, 'creole');
  assert.deepEqual(result.input.tracks[0].states, ['Still', 'Fast', 'Slow']);
  assert.deepEqual(Object.entries(result.input.tracks[0].stateLabels), [['Slow', '__Slow__']]);
  assert.deepEqual(result.sourceMap['tracks.0.stateLabels.Slow.$display.0'], { line: 3, column: 10 });
});

test('positive absolute cursors with explicit duration retain a zero-based window', () => {
  const diagram = parseText(text('diagram timing', 'robust Lamp', '@3', 'Lamp is Lit', 'duration 9', 'unit us'));
  assert.equal(diagram.startTime, undefined);
  assert.equal(diagram.duration, 9);
  assert.equal(diagram.unit, 'us');
  assert.deepEqual(diagram.tracks[0].initial, { kind: 'hidden' });
  assert.deepEqual(diagram.tracks[0].changes, [{ at: 3, state: 'Lit' }]);
});

test('bare initial, empty, and hidden robust signals retain distinct source meanings', () => {
  const snapshot = parseText(text('robust Sensor', 'Sensor is Offline', 'robust Unset'));
  assert.equal(snapshot.duration, 0);
  assert.deepEqual(snapshot.tracks[0].prelude, { state: 'Offline' });
  assert.deepEqual(snapshot.tracks[1].initial, { kind: 'hidden' });
  assert.equal(snapshot.tracks[1].label, '');
  const track = parseText(text('robust Sensor', '@0', 'Sensor is {hidden}', '@4', 'Sensor is {-}')).tracks[0];
  assert.deepEqual(track.initial, { kind: 'hidden' });
  assert.deepEqual(track.changes, [{ at: 4, state: '{-}' }]);
});

test('wrapped failures and windows use physical source lines', () => {
  const source = text('@startuml', '  robust Box', '@7', '   Wrong is Ready', '@enduml');
  const failure = validate(source);
  assert.equal(failure.ok, false);
  assert.equal(failure.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(failure.diagnostics[0].location, { line: 4, column: 4 });
  const outside = validate(text('diagram timing', 'robust Box', 'duration 2', '@5', '  Box is Late'));
  assert.equal(outside.ok, false);
  assert.equal(outside.diagnostics[0].code, 'time-range');
  assert.deepEqual(outside.diagnostics[0].location, { line: 5, column: 3 });
});

test('document sets route Timing independently of Class and Sequence names', () => {
  const packet = text('@startuml', 'class Reading {', '  robust trait', '}', '@enduml',
    '@startuml', 'robust "Door" as a.b', 'robust _track_1', '@0', 'a.b is open', '@enduml',
    '@startuml', 'participant Clock', 'Clock  -> Watcher : reply', '@enduml');
  const result = parseDocumentSet(packet);
  const items = result.documents.map(({ diagram }) => diagram);
  assert.deepEqual(items.map(diagram => diagram.type), ['class', 'timing', 'sequence']);
  assert.deepEqual(items[1].tracks.map(track => track.id), ['_track_2', '_track_1']);
});

test('relative and absolute cursors share a signed, fractional window', () => {
  const source = text('robust A', '@-4', 'A is Cool', '@+2.5', 'A is Warm', '@+7');
  const diagram = parseText(source);
  assert.equal(diagram.startTime, -4);
  assert.equal(diagram.duration, 9.5);
  assert.deepEqual(diagram.tracks[0].changes, [{ at: -1.5, state: 'Warm' }]);
});

test('an anchor offset can run before its definition time and sets the window minimum', () => {
  const source = text('robust A', '@10 as :alarm', 'A is Hot', '@:alarm-2.5 as :check', 'A is Warm', '@:check+4');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.startTime, 7.5);
  assert.equal(result.input.duration, 4);
  assert.equal(result.input.tracks[0].initial, 'Warm');
  assert.deepEqual(result.sourceMap.startTime, { line: 4, column: 1 });
});

test('track selection changes the owner while relative expressions still use the shared cursor', () => {
  const source = text('robust A', 'robust B', '0 is Offset', '@A', '+2 is Idle', '@B', '+3 is Active', '@8');
  const diagram = parseText(source);
  const [first, second] = diagram.tracks;
  assert.deepEqual(first.changes, [{ at: 2, state: 'Idle' }]);
  assert.equal(second.initial, 'Offset');
  assert.deepEqual(second.changes, [{ at: 5, state: 'Active' }]);
  assert.equal(diagram.duration, 8);
});

test('rebinding an anchor retains an unlabeled former tick and keeps first origins', () => {
  const source = text('robust A', 'manual time-axis', '@2 as :mark', 'A is A', '@5 as :mark', 'A is B', '@:mark+2', 'A is C', '@7 as :last');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.timeTicks, [{ at: 2 }, { at: 5, label: 'mark' }, { at: 7 }]);
  assert.equal(result.diagnostics[0].code, 'timing-anchor-redefined');
  assert.deepEqual(result.sourceMap['timeTicks.2.at'], { line: 7, column: 1 });
  assert.deepEqual(result.sourceMap['tracks.0.states.2'], { line: 4, column: 6 });
});

test('the runnable anchor example renders labels on the exact authored ticks', async () => {
  const source = await readFile(new URL('../examples/timing-anchors.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.deepEqual(layout.ticks.map(({ at, label }) => [at, label]),
      [[0, 'test'], [4, 'handoff'], [5.5, '5.5'], [6, '6'], [10, 'stable']]);
    assert.match(svg, /handoff/);
  }
  const hidden = parseText(text('robust Fan', 'hide time-axis', 'mode compact', '@0', 'Fan is Spinning', '@4'));
  assert.equal(hidden.timeAxis, 'hidden');
  assert.equal(hidden.compact, true);
});

test('unknown selectors and forward anchors identify the command that failed', () => {
  for (const [command, message] of [['  @Missing', /Unknown timing track/], ['  @:later-1', /Unknown timing anchor/],
    ['  @3 as later', /Expected @TIME/]]) {
    const result = compileText(text('robust A', command));
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
  }
});

test('message offsets share the cursor but neither endpoint moves it', () => {
  const source = text('robust A', 'robust B', '@-2', 'A@+2 -> B@+4 : Request', 'A is Send', '@+8');
  const diagram = parseText(source);
  assert.deepEqual(diagram.messages, [{ from: { track: 'A', at: 0 }, to: { track: 'B', at: 2 }, label: 'Request' }]);
  assert.equal(diagram.tracks[0].initial, 'Send');
  assert.equal(diagram.startTime, -2);
  assert.equal(diagram.duration, 8);
});

test('constraints resolve the target offset from their first endpoint', () => {
  const source = text('robust A', 'robust B', '@B', '@2', 'A@-2<->@+7:{Wait}', '@-1 <-> @+6 : selected');
  const diagram = parseText(source);
  assert.deepEqual(diagram.constraints, [
    { from: { track: 'A', at: -2 }, to: { track: 'A', at: 5 }, label: '{Wait}' },
    { from: { track: 'B', at: -1 }, to: { track: 'B', at: 5 }, label: 'selected' },
  ]);
  assert.equal(diagram.startTime, -2);
  assert.equal(diagram.duration, 7);
});

test('endpoint times expand the domain without manufacturing ruler ticks', () => {
  const source = text('robust A', 'robust "Recipient" as B.two', 'manual time-axis', '@1 as :ready', 'A@-3->B.two@:ready+4:handoff');
  const diagram = parseText(source);
  assert.equal(diagram.startTime, -3);
  assert.equal(diagram.duration, 8);
  assert.deepEqual(diagram.timeTicks, [{ at: 1, label: 'ready' }]);
  assert.equal(diagram.messages[0].to.track, diagram.tracks[1].id);
});

test('message endpoints and caption rows retain authored source columns', () => {
  const source = text('robust A', 'robust B', '  A@0->B@+4:handoff\\ncomplete');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.sourceMap['messages.0.from.at'], { line: 3, column: 5 });
  assert.deepEqual(result.sourceMap['messages.0.to.track'], { line: 3, column: 8 });
  assert.deepEqual(result.sourceMap['messages.0.label.$display.1'], { line: 3, column: 22 });
});

test('invalid message heads and undeclared message ends report their own token', () => {
  for (const [row, code, column] of [['A <- B', 'text-unsupported', 3], ['A -> Missing', 'text-syntax', 6],
    ['A@next -> B : unknown time', 'text-syntax', 3]]) {
    const result = compileText(text('robust A', 'robust B', row));
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.deepEqual(result.diagnostics[0].location, { line: 3, column });
  }
});

test('the handoff example draws point arrows, duration lines, and a same-instant return', async () => {
  const source = await readFile(new URL('../examples/timing-handoff.ink', import.meta.url), 'utf8');
  assert.equal(parseText(source).messages.length, 3);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.equal(layout.constraints.length, 1);
    const loop = layout.messages[2];
    assert.deepEqual(loop.from, loop.to);
    assert.equal(loop.route.length, 5);
    assert.ok(loop.route[1].x > loop.from.x && loop.route[3].y > loop.to.y);
    assert.match(svg, /data-timing-message="2"/);
    assert.match(svg, /data-timing-constraint="0"/);
  }
});

test('standalone Timing notes attach to the current coordinate and retain physical rows', () => {
  const source = text('robust A', '@3', 'note top of A : Inspect\\nRecord', 'note bottom of A',
    '   Valve one', '     Valve two', '', '   Valve three', 'end note', '@5');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.notes, [
    { track: 'A', at: 3, position: 'top', label: 'Inspect\nRecord' },
    { track: 'A', at: 3, position: 'bottom', label: 'Valve one\nValve two\n\nValve three' },
  ]);
  assert.deepEqual(result.sourceMap['notes.0.label.$display.1'], { line: 3, column: 26 });
  assert.deepEqual(result.sourceMap['notes.1.label.$display.1'], { line: 6, column: 6 });
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['timing-note-extension', 'timing-note-extension']);
});

test('standalone note blocks parse literal diagram-like statements and leave the cursor in place', () => {
  const source = text('@startuml', 'robust A', 'note top of A', '   class Marker', '   newpage', '   @42', '   title',
    'end note', '@2', '  A is Settled', '@enduml');
  const diagram = parseText(source);
  assert.equal(diagram.type, 'timing');
  assert.equal(diagram.notes[0].label, 'class Marker\nnewpage\n@42\ntitle');
  assert.equal(diagram.notes[0].at, 0);
  assert.equal(diagram.duration, 2);
  assert.deepEqual(diagram.tracks[0].changes, [{ at: 2, state: 'Settled' }]);
});

test('assignment captions are separate from quoted state content and point to the state coordinate', () => {
  const source = text('robust A', 'A is Ready : boot', '@4', 'A is "C:Hot" : Reason: valves\\nCall');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.tracks[0].changes, [{ at: 4, state: 'C:Hot' }]);
  assert.deepEqual(result.input.notes.map(({ label, at, shape }) => [label, at, shape]),
    [['boot', 0, 'plain'], ['Reason: valves\nCall', 4, 'plain']]);
  assert.equal(result.diagnostics[0].code, 'timing-caption-initial');
  assert.deepEqual(result.sourceMap['notes.1.label.$display.1'], { line: 4, column: 32 });
});

test('duplicate states discard the new caption and alias lowering keeps notes on the authored track', () => {
  const source = text('robust "Fan" as fan.1', '@2', 'fan.1 is Ready : first', 'fan.1 is Hot : second',
    'note top of fan.1 : third');
  const diagram = parseText(source);
  assert.deepEqual(diagram.notes.map(({ track, label }) => [track, label]), [['_track_1', 'first'], ['_track_1', 'third']]);
});

test('malformed and unclosed notes retain their physical source entry', () => {
  for (const [rows, message, column] of [
    [['   note top of A :'], /inline timing note needs text/, 4],
    [['   note top of A', 'row'], /Unclosed timing note/, 4],
    [['   note top of Missing: text'], /Unknown timing track/, 16],
  ]) {
    const result = validate(text('@startuml', 'robust A', ...rows, '@enduml'));
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: 3, column });
  }
});

test('the inspection example draws folded notes and plain point captions separately', async () => {
  const source = await readFile(new URL('../examples/timing-inspection.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.deepEqual(layout.notes.map(({ index, note }) => [index, note.at, note.shape]), [
      [0, 4, 'plain'], [2, 12, 'plain'], [1, 4, 'folded'],
    ]);
    assert.match(svg, /data-timing-note-shape="folded"/);
    assert.match(svg, /data-timing-note-shape="plain"/);
  }
});

test('highlight endpoints observe the same cursor without advancing it or adding ticks', () => {
  const source = text('robust A', 'manual time-axis', '@3', 'highlight +2 to +8 : inspection', 'A is Ready');
  const model = parseText(source);
  assert.deepEqual(model.highlights, [{ from: 5, to: 11, label: 'inspection' }]);
  assert.equal(model.startTime, 3);
  assert.equal(model.duration, 8);
  assert.equal(model.tracks[0].initial, 'Ready');
  assert.deepEqual(model.timeTicks, [{ at: 3 }]);
});

test('reversed compact highlights normalize the range and retain authored token origins', () => {
  const result = compileText(text('robust A', '  highlight 7 to 2 : review'));
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.highlights, [{ from: 2, to: 7, label: 'review' }]);
  assert.equal(result.input.startTime, 2);
  assert.equal(result.diagnostics[0].code, 'timing-highlight-order');
  assert.deepEqual(result.sourceMap['highlights.0.from'], { line: 2, column: 13 });
  assert.deepEqual(result.sourceMap['highlights.0.to'], { line: 2, column: 18 });
});

test('an instant highlight keeps its boundary and caption in both backends', async () => {
  const source = text('robust A', 'highlight 3 to 3 : calibrate');
  const result = compileText(source);
  assert.equal(result.diagnostics[0].code, 'text-native-render-failure');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.equal(layout.highlights[0].from, layout.highlights[0].to);
    assert.match(svg, /data-timing-highlight="0" data-from="3" data-to="3"/);
    assert.match(svg, /calibrate/);
  }
});

test('source highlight gradients and boundary literals map independently', () => {
  const source = text('robust A', 'highlight 0 to 6 #yellow|lightblue;line.dotted:teal : observe');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.highlights[0].style, {
    background: { kind: 'linear-gradient', from: 'yellow', to: 'lightblue', direction: 'horizontal' }, color: '#008080',
  });
  assert.equal(result.diagnostics[0].code, 'timing-paint-ignored');
});

test('invalid highlight sources use the anchor, paint, or caption token locations', () => {
  for (const [row, code, column] of [
    ['highlight :unknown to 7', 'text-syntax', 11],
    ['highlight 0 to 7 #unknown : test', 'text-syntax', 18],
    ['highlight 0 to 7 #back:pink;line:red:test', 'text-syntax', 37],
  ]) {
    const result = compileText(text('robust A', row));
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column });
  }
});

test('source, JSON and builder use the same highlight geometry and paint', async () => {
  const source = text('robust "Fan" as fan', '@0', 'fan is Cooling', 'highlight 1 to 5 #pink;line:teal : observe', '@6');
  const parsed = parseText(source);
  const built = diagram('timing', { duration: 6 }).track('fan', 'Fan', ['Cooling'], 'Cooling')
    .highlight({ from: 1, to: 5, label: 'observe', style: { background: 'pink', color: '#008080' } });
  const { svg } = await render(source);
  assert.equal(svg, (await render(parsed)).svg);
  assert.equal(svg, (await render(built)).svg);
  assert.match(svg, /stroke="#008080"/);
});

test('canonical ranges reject out-of-window and reversed boundaries with their field paths', () => {
  const model = parseText(text('robust A', '@0', 'A is Ready', '@6'));
  const result = validate({ ...model, highlights: [{ from: 4, to: -1, label: 'bad' }] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['time-range', 'highlights.0.to'], ['time-order', 'highlights.0.to'],
  ]);
});

test('the runnable highlight example paints ordered underlays and measures intersecting captions', async () => {
  const source = await readFile(new URL('../examples/timing-windows.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.ok(svg.indexOf('data-timing-highlight="0"') < svg.indexOf('data-track="pressure"'));
    assert.match(svg, /Pressure rise/);
    assert.match(svg, /Observe stable pressure/);
    assert.ok(layout.highlights[1].to > layout.highlights[0].to);
  }
  const crowded = text('robust A', '@10', 'highlight 0 to .1 : Pressure rises', 'highlight 0 to .2 : Pressure confirmed');
  const { layout } = await render(crowded);
  assert.notEqual(layout.highlights[0].label.y, layout.highlights[1].label.y);
  assert.ok(layout.highlights.every(mark => mark.label.y < layout.tracks[0].top));
});

test('read and render the explicit Timing scale independently of export sizing', async () => {
  const source = text('robust A', 'scale 100 as 50 pixels', 'scale 1.5', '@0', 'A is Starting', '@1000');
  const model = parseText(source);
  assert.deepEqual(model.scale, { units: 100, pixels: 50 });
  assert.equal(model.exportOptions.scale, 1.5);
  const { layout, export: finished } = await render(source);
  assert.equal(layout.plotWidth, 500);
  assert.equal(layout.scale, .5);
  assert.equal(finished.factor, 1.5);
  assert.deepEqual(layout.ticks.map(tick => tick.label), ['0', '100', '200', '300', '400', '500', '600', '700', '800', '900', '1000']);
});

test('ruler-scale steps originate at the negative authored start in both renderers', async () => {
  const source = await readFile(new URL('../examples/timing-scale.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(source, { renderer });
    assert.equal(layout.startTime, -5);
    assert.equal(layout.plotWidth, 350);
    assert.deepEqual(layout.ticks.map(({ at, x }) => [at, x - layout.xOrigin]),
      [[-5, 0], [0, 70], [5, 140], [10, 210], [15, 280], [20, 350]]);
  }
});

test('decimal scale counts include the last in-range tick and snapshots retain width', async () => {
  const source = text('robust A', 'scale 0.1 as 20 pixels', '@0', 'A is Early', '@0.3');
  const { layout } = await render(source);
  assert.deepEqual(layout.ticks.map(tick => tick.label), ['0', '0.1', '0.2', '0.3']);
  assert.ok(Math.abs(layout.plotWidth - 60) < 1e-12);
  const snapshot = await render(text('robust A', 'scale 5 as 100 pixels', '@-3', 'A is Early'));
  assert.equal(snapshot.layout.plotWidth, 32);
  assert.deepEqual(snapshot.layout.ticks.map(tick => tick.at), [-3]);
});

test('canonical and compact scale budgets constrain pixel width and automatic ticks separately', () => {
  const max = text('robust A', 'scale 1 as 100 pixels', '@0', '@100000');
  const rejected = validate(max);
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.diagnostics.map(({ code, path, location }) => [code, path, location.line]), [
    ['timing-budget', 'scale', 2], ['timing-budget', 'scale.units', 2],
  ]);
  const manual = validate(text('robust A', 'manual time-axis', 'scale 1 as 0.01 pixels', '@0', '@100000'));
  assert.equal(manual.ok, true);
  assert.deepEqual(manual.diagram.timeTicks, [{ at: 0 }, { at: 100000 }]);
});

test('duplicate Timing scales and invalid units are located at the Timing command', () => {
  const duplicate = validate(text('robust A', 'scale 10 as 50 pixels', 'scale 20 as 50 pixels'));
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.diagnostics[0].location.line, 3);
  const zero = validate(text('robust A', '  scale 0 as 50 pixels', '@5'));
  assert.equal(zero.ok, false);
  assert.equal(zero.diagnostics[0].path, 'scale.units');
  assert.deepEqual(zero.diagnostics[0].location, { line: 2, column: 3 });
});
