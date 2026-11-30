import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getOpenIconic, openIconicNames } from '@inkstick/core';

const read = file => readFileSync(new URL('../' + file, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('the bundled Open Iconic names and license match the pinned catalog provenance', () => {
  const provenance = JSON.parse(read('third_party/open-iconic/provenance.json'));
  assert.equal(digest(read(provenance.output)), provenance.outputSha256);
  assert.equal(digest(read('third_party/open-iconic/LICENSE')), provenance.licenseSha256);
  assert.deepEqual(openIconicNames, Object.keys(provenance.icons).map(file => file.slice(0, -4)).sort());
  assert.equal(openIconicNames.length, 223);
});

test('Open Iconic lookup retains original drawing geometry and a case-sensitive identity', () => {
  const icon = getOpenIconic('check');
  assert.equal(icon.kind, 'svg');
  assert.equal(icon.width, 8);
  assert.equal(icon.height, 8);
  assert.match(icon.svg, /<path d="M6\.41/);
  assert.equal(getOpenIconic('check'), icon);
  assert.ok(Object.isFrozen(icon) && Object.isFrozen(openIconicNames));
  for (const name of ['Check', 'not-an-icon', '__proto__', 'constructor']) assert.equal(getOpenIconic(name), undefined);
});
