import assert from 'node:assert/strict';
import test from 'node:test';
import { emojiFootprint, emojiReference } from '@inkstick/core';

test('emoji references retain their spelling and distinguish tints from grayscale', () => {
  assert.deepEqual(emojiReference(':SMILE:'), { name: 'SMILE' });
  assert.deepEqual(emojiReference('#0:1f604:'), { name: '1f604', grayscale: true });
  assert.deepEqual(emojiReference('#AAA:smile:'), { name: 'smile', grayscale: true });
  assert.deepEqual(emojiReference('#10A08080:smile:'), { name: 'smile', color: '#10A080' });
  assert.deepEqual(emojiReference('#teal:smile:'), { name: 'smile', color: '#008080' });
});

test('unknown tint values remain available for diagnostics and non-references stay literal', () => {
  assert.deepEqual(emojiReference('#mystery:smile:'), { name: 'smile', invalidColor: 'mystery' });
  for (const invalid of [':', '::', '#:smile:', ':half-name:', '<:smile:>', 'smile', '#red:smile']) {
    assert.equal(emojiReference(invalid), undefined);
  }
});

test('the emoji viewport is square and rejects non-finite and excessive sizes', () => {
  assert.deepEqual(emojiFootprint(18), { width: 27, height: 27 });
  assert.deepEqual(emojiFootprint(0), { width: 0, height: 0 });
  assert.deepEqual(emojiFootprint(8192 / 1.5), { width: 8192, height: 8192 });
  for (const size of [-1, Infinity, NaN, 5500]) assert.throws(() => emojiFootprint(size), /8192 logical pixels/);
});
