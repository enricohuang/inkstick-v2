import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, renderText, terminalWidth } from '@inkstick/core';

const load = async name => JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));

test('terminal ruler preserves exact authored ticks and notes as text', async () => {
  const input = await load('timing-exact-captions');
  const { text, model } = await renderText(input);
  assert.deepEqual(model, parseModel(input));
  for (const caption of ['9007199254740993.000', '9007199254740995.125', '9007199254741001.000',
    'Challenge received', 'Age < limit', 'Record the release', 'artifact ticks']) {
    assert.ok(text.includes(caption), caption);
  }
});

test('both formats keep the same gaps, tracks, nested labels and messages', async () => {
  const input = await load('timing-gaps');
  const ascii = await renderText(input, { format: 'atxt' });
  const unicode = await renderText(input, { format: 'utxt' });
  assert.deepEqual(ascii.model.tracks, unicode.model.tracks);
  assert.deepEqual(unicode.model.tracks[0].changes[2].state, { kind: 'hidden' });
  for (const output of [ascii, unicode]) {
    const lines = output.text.slice(0, -1).split('\n');
    assert.equal(Math.max(...lines.map(terminalWidth)), output.columns);
    assert.equal(lines.length, output.rows);
    for (const label of ['Door condition', 'Auxiliary observer', 'pickup accepted', 'releasing'])
      assert.ok(output.text.includes(label), label);
  }
  assert.match(ascii.text, /[- ]{4,}/);
  assert.match(unicode.text, /[─ ]{4,}/);
});

test('hidden Timing ruler leaves traces and labels and omits tick labels and unit', async () => {
  const input = await load('timing-exact-captions');
  const output = await renderText({ ...input, timeAxis: 'hidden', timeTicks: undefined });
  assert.match(output.text, /Door condition/);
  assert.match(output.text, /Challenge received/);
  assert.doesNotMatch(output.text, /9007199254740993|artifact ticks/);
});

test('timing builder and canonical object have identical output bytes', async () => {
  const input = await load('timing');
  const { text } = await renderText(input);
  const builder = diagram('timing', { title: 'Door trace', duration: 8 })
    .track('door', 'Door interlock', ['Locked', 'Open'], 'Locked')
    .change('door', 4, 'Open');
  assert.ok(text.includes(input.title));
  assert.equal((await renderText(builder)).text, (await renderText(builder.build())).text);
});
