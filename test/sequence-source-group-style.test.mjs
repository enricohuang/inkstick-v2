import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-group-style-source.ink', import.meta.url), 'utf8');
const grouped = 'participant Desk\nparticipant Locker\ngroup Pickup\nDesk -> Locker: Open\nend';
const styling = field => '<style>\nsequenceDiagram {\n group { ' + field + ' }\n}\n</style>\n';

test('compact group roles choose distinct body, tab, detail and guard styles', async () => {
  const model = parseText(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const [group, alternative] = layout.frames;
    assert.equal(group.style.background, 'lightblue');
    assert.equal(group.style.cornerRadius, 9);
    assert.equal(group.style.shadow, 6);
    assert.equal(group.headerStyle.inherit, false);
    assert.equal(group.headerStyle.background, 'ivory');
    assert.equal(group.headerRows[0].appearance.style.color, '#800080');
    assert.equal(group.labelRows[0].appearance.style.color, '#006400');
    assert.ok(alternative.guards.every(guard => guard.captionRows[0].appearance.size === 18));
    assert.match(svg, /data-shadow-distance="6"/);
  }
});

test('the compact group scope selects ordinary frame notation', async () => {
  const diagram = styling('RoundCorner 18') + grouped + '\npartition Inventory\nDesk -> Locker: File receipt\nend';
  const { layout } = await render(parseText(diagram));
  assert.equal(layout.frames[0].style.cornerRadius, 9);
  assert.equal(layout.frames[1].operator, 'partition');
  assert.equal(layout.frames[1].style, undefined);
});

test('an invalid winning shadow keeps its include origin and later paint can replace it', () => {
  const options = { sourceName: 'parcel.ink',
    include: createMemoryIncludeResolver({ 'group-style.ink': styling('Shadowing 3.4.5').trimEnd() }) };
  const active = compileText('!include group-style.ink\n' + grouped, options);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.map(issue => [issue.code, issue.location.file, issue.location.line, issue.location.column]),
    [['text-syntax', 'group-style.ink', 3, 9]]);
  const later = compileText(styling('Shadowing 3.4.5; Shadowing 7') + grouped);
  assert.ok(later.ok);
  assert.deepEqual(later.input.styleRules.map(rule => rule.style.shadow), [0, 7]);
  assert.deepEqual(later.diagnostics.map(issue => issue.code), ['text-style-noop']);
});
