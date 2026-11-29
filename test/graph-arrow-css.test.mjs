import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-arrow-css.ink', import.meta.url), 'utf8');
const sheet = rule => '<style>\n' + rule + '\n</style>\n';
const relationship = 'class Desk\nclass Records\nDesk --> Records : Send the signed copy';
const conversation = 'participant Desk\nparticipant Records\nDesk -> Records <<filing>> : Send the signed copy\n';

test('a Class Arrow expands to the supported structural families at a single origin', () => {
  const src = sheet('classDiagram { Arrow { LineColor #326b7b; } }') + relationship;
  const compiled = compileText(src, { sourceName: 'archive.ink' });
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.styleRules.filter(rule => rule.selector.target === 'edge').map(rule => rule.selector.diagram),
    ['class', 'package', 'profile', 'composite-structure']);
  assert.deepEqual(compiled.sourceMap['styleRules.0.style.color'], { line: 2, column: 23, file: 'archive.ink' });
});

test('a global Arrow class paints only later source rows with that class', async () => {
  const src = conversation + sheet('Arrow { .filing { LineColor #326b7b; } }') + 'Records -> Desk <<FILING>> : Acknowledge';
  const compiled = validate(src);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.diagram.styleRules[1].selector.excludeKinds, ['initial', 'final', 'choice']);
  assert.deepEqual((await render(src, { metadata: false })).layout.rows.map(row => row.event.style?.color), [undefined, '#326b7b']);
});

test('Arrow caption alignment uses the Sequence role', () => {
  const result = validate(sheet('Arrow { HorizontalAlignment direction; }') + relationship);
  assert.ok(result.ok);
  assert.equal(result.diagram.styleRules[0].selector.diagram, 'sequence');
  assert.equal(result.diagram.styleRules[0].style.messageLabelAlignment, 'source');
  const graph = validate(sheet('classDiagram { Arrow { HorizontalAlignment right; } }') + relationship);
  assert.ok(graph.ok);
  assert.match(graph.diagnostics[0].hint, /sequence arrows/);
});

for (const renderer of rendererNames) {
  test(`${renderer} combines an unqualified pen and scoped Class Arrow typography`, async () => {
    const settings = { renderer, metadata: false };
    const compiled = validate(example);
    assert.ok(compiled.ok);
    const output = await render(example, settings);
    const style = output.layout.edges[0].edge.style;
    assert.equal(style.width, 3);
    assert.equal(style.strokeGradient.direction, 'horizontal');
    assert.deepEqual(style.text, { bold: false, italic: true, color: '#2b6949', size: 17 });
    assert.match(output.svg, /gradientUnits="userSpaceOnUse"/);
    assert.equal(output.svg, (await render(compiled.diagram, settings)).svg);
  });
}
