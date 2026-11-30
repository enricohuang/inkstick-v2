import assert from 'node:assert/strict';
import test from 'node:test';
import { iconFootprint, iconReference } from '@inkstick/core';

test('Open Iconic supports compact, comma-separated and braced modifiers', () => {
  const expected = { name: 'check', scale: 0.5, color: '#000080' };
  for (const token of ['#navy&check*.5', '&check,scale=0.5,color=navy', '&check{scale=.5,color=000080}']) {
    assert.deepEqual(iconReference(token), expected);
  }
  assert.deepEqual(iconReference('#red&check{color=navy}'), { ...expected, scale: 1 });
  assert.deepEqual(iconReference('&未知-2'), { name: '未知-2', scale: 1 });
});

test('unrecognized modifiers stay literal and recognized invalid paint reports its value', () => {
  assert.equal(iconReference('&check{color=red,scale=2}'), undefined);
  assert.equal(iconReference('&check*0.3,width=4'), undefined);
  assert.equal(iconReference('&check{scale=-1}'), undefined);
  assert.throws(() => iconReference('&check,color=misspelled'), /Invalid icon color "misspelled"/);
});

test('icon footprints keep the clearance and enforce the logical side budget', () => {
  assert.deepEqual(iconFootprint(iconReference('&check*.75'), 18), { width: 11, height: 11 });
  assert.deepEqual(iconFootprint(iconReference('&check*0'), 12), { width: 2, height: 2 });
  assert.deepEqual(iconFootprint(iconReference('&check*1023.75'), 12), { width: 8192, height: 8192 });
  assert.throws(() => iconFootprint(iconReference('&check*1024'), 12), /8192 logical pixels/);
  assert.throws(() => iconFootprint({ name: 'check', scale: NaN }, 12), /nonnegative/);
});
