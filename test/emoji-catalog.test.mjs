import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { emojiAttribution, emojiCatalog, emojiCode, emojiCodes, emojiNames, getEmoji } from '@inkstick/core';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('the original artwork hashes and both upstream license records are packaged', () => {
  const artwork = JSON.parse(read('third_party/twemoji/provenance.json'));
  const metadata = JSON.parse(read('third_party/gemoji/provenance.json'));
  assert.equal(digest(read(artwork.output)), artwork.outputSha256);
  assert.equal(digest(read('third_party/twemoji/LICENSE-GRAPHICS')), artwork.licenseSha256);
  assert.equal(digest(read('third_party/twemoji/LICENSE')), artwork.sourceNoticeSha256);
  assert.equal(digest(read('third_party/gemoji/LICENSE')), metadata.licenseSha256);
  assert.deepEqual(emojiCodes, Object.keys(artwork.artwork).map(file => file.slice(0, -4)).sort());
  for (const code of emojiCodes) assert.equal(digest(getEmoji(code).svg), artwork.artwork[code + '.svg']);
});

test('emoji aliases share a frozen geometry snapshot and retain their preferred names', () => {
  assert.equal(emojiNames.length, 2337);
  assert.equal(emojiCode('SMILE'), '1f604');
  assert.equal(emojiCatalog.smile, 'smile');
  assert.equal(getEmoji('SMILE'), getEmoji('1f604'));
  assert.equal(emojiCode('100'), '1f4af');
  assert.equal(getEmoji('1f349').height, 36);
  assert.match(getEmoji('1f349').svg, /viewBox="0 0 36 25\.22"/);
  assert.ok(Object.isFrozen(getEmoji('SMILE')));
  assert.equal(getEmoji('constructor'), undefined);
  assert.match(emojiAttribution, /Twemoji.*CC-BY 4\.0/);
});
