import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const boxSource = 'box "Parcel service"\nparticipant Desk\nparticipant Locker\nend box\nDesk -> Locker: Open';

test('compact box stroke and measured typography retain distinct roles from the lifelines', async () => {
  const source = await readFile(new URL('../examples/sequence-box-style-source.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  assert.equal(model.styleRules.length, 6);
  assert.ok(model.styleRules.every(rule => rule.selector.target === 'box' && rule.selector.diagram === 'sequence'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(model, { renderer });
    const [box] = layout.boxes;
    assert.equal(box.style.cornerRadius, 12);
    assert.equal(box.style.background, '#add8e6');
    assert.deepEqual(box.style.dash, [4, 2]);
    assert.equal(box.captionRows[0].appearance.size, 20);
    assert.equal(layout.lifelines[0].participant.style, undefined);
  }
});

test('a box selector under a different family retains its scope', async () => {
  const model = parseText('<style>\nclassDiagram { box { LineColor Green } }\n</style>\n' + boxSource);
  assert.ok(model.styleRules.every(rule => rule.selector.diagram !== 'sequence'));
  assert.equal((await render(model)).layout.boxes[0].style, undefined);
});

test('native box no-ops and malformed CSS geometry have separate located diagnostics', () => {
  const noOps = compileText('<style>\nbox {\nShadowing 6\nDiagonalCorner 8\n}\n</style>\nskinparam BoxFontSize 20\n' + boxSource);
  assert.ok(noOps.ok);
  assert.deepEqual(noOps.diagnostics.map(issue => [issue.code, issue.location.line]),
    [['text-style-noop', 3], ['text-style-noop', 4], ['text-style-noop', 7]]);
  const rejected = compileText('<style>\nbox {\nRoundCorner 3.4.5\n}\n</style>\n' + boxSource);
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.diagnostics.map(issue => [issue.code, issue.location.line, issue.location.column]),
    [['text-syntax', 3, 1]]);
});
