import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-shared-view-anchors.ink', import.meta.url), 'utf8');
const participants = ['A','B','C','D'].map(id => ({ id, label: id }));
const message = (from, to, label, parallel) => ({ type:'message', from, to, label, parallel });
const group = { type:'group', label:'Review', events:[message('C','D','Record')] };
const from = events => ({ type:'sequence', participants, events });

for (const renderer of rendererNames) test(renderer + ' aligns the frame heading and divider with their adjacent messages', async () => {
  const { layout } = await render(source, { renderer });
  const [reserve, register, divider, release, handoff] = layout.rows;
  const [frame] = layout.frames;
  assert.equal(reserve.y, frame.y + frame.headerHeight - 8);
  assert.ok(register.y > reserve.y);
  assert.ok(divider.y > frame.y + frame.height);
  assert.equal(release.y, divider.y + 31);
  assert.ok(handoff.y > release.y);
});

test('a parallel row after a frame keeps its header anchor and later rows clear the frame', async () => {
  const { layout } = await render(from([group, message('A','B','Release',true), message('A','B','Confirm')]));
  const [archived, release, confirm] = layout.rows;
  const [frame] = layout.frames;
  assert.equal(release.y, frame.y + frame.headerHeight - 8);
  assert.ok(release.y < archived.y);
  assert.ok(confirm.y > frame.y + frame.height);
});

test('a visible reference anchors a parallel row and explicit space resets that anchor', async () => {
  const reference = { type:'reference', over:['C','D'], label:'Prior intake' };
  const release = message('A','B','Release',true);
  const direct = (await render(from([reference, release]))).layout;
  assert.equal(direct.rows[0].y, direct.references[0].y + 31);
  const spaced = (await render(from([reference, { type:'space', height:32 }, release]))).layout;
  assert.ok(spaced.rows[0].y > spaced.references[0].y + spaced.references[0].height);
});
