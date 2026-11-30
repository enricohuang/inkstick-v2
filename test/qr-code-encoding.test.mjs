import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  compileQrCode, maxQrCodeCharacters, maxQrCodeDimension, QrCodeError, qrCodeFootprint,
} from '@inkstick/core';

test('the pinned MIT encoder and complete license match their public source receipt', () => {
  const folder = new URL('../third_party/qrcodegen/', import.meta.url);
  const provenance = JSON.parse(readFileSync(new URL('provenance.json', folder), 'utf8'));
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const source = readFileSync(new URL('../src/vendor/qrcodegen.ts', import.meta.url));
  assert.equal(digest(source), provenance.adaptedSha256);
  assert.equal(digest(readFileSync(new URL('LICENSE', folder))), provenance.licenseSha256);
  assert.equal(provenance.license, 'MIT');
  const original = source.subarray(source.indexOf('/*'), source.lastIndexOf('\nexport {'));
  assert.equal(digest(original), provenance.originalSha256);
});

test('the Model 2 SVG describes the original binary grid and quiet zone', () => {
  const symbol = compileQrCode('HELLO 42');
  assert.equal(symbol.version, 1);
  assert.equal(symbol.modules.length, 21);
  assert.ok(symbol.modules.every(row => /^[01]{21}$/.test(row)));
  assert.equal(symbol.quietZone, 4);
  assert.deepEqual([symbol.width, symbol.height], [29, 29]);
  assert.match(symbol.svg, /viewBox="0 0 29 29"><rect width="29" height="29" fill="#ffffff"/);
  assert.match(symbol.svg, /d="M4 4h7v1h-7z/);
  assert.equal(compileQrCode('HELLO 42'), symbol);
  assert.ok(Object.isFrozen(symbol) && Object.isFrozen(symbol.modules));
  assert.notDeepEqual(compileQrCode('Parcel é 🧭').modules, symbol.modules);
});

test('numeric, alphanumeric and byte modes reach their level L capacity', () => {
  for (const [character, bound] of [['1', maxQrCodeCharacters], ['Z', 4296], ['x', 2953]]) {
    const max = compileQrCode(character.repeat(bound));
    assert.equal(max.version, 40);
    assert.equal(max.modules.length, 177);
    assert.equal(max.width, 185);
    assert.throws(() => compileQrCode(character.repeat(bound + 1)),
      error => error instanceof QrCodeError && error.unsupported);
  }
  for (const input of ['', '\u0000', '\ud800', '\udfff']) {
    assert.throws(() => compileQrCode(input), error => error instanceof QrCodeError && !error.unsupported);
  }
});

test('a measured footprint rounds once and rejects values outside its bounds', () => {
  const source = 'HELLO 42';
  assert.deepEqual(qrCodeFootprint({ source, scale: 3 }), { width: 87, height: 87 });
  assert.deepEqual(qrCodeFootprint({ source, scale: 0.5 }), { width: 15, height: 15 });
  assert.equal(qrCodeFootprint({ source, scale: maxQrCodeDimension / 29 }).width, maxQrCodeDimension);
  assert.throws(() => qrCodeFootprint({ source, scale: 0.001 }), /empty display square/);
  for (const scale of [0, -1, Infinity, NaN]) {
    assert.throws(() => qrCodeFootprint({ source, scale }), /finite and greater than zero/);
  }
  assert.throws(() => qrCodeFootprint({ source, scale: 8193 / 29 }),
    error => error instanceof QrCodeError && error.unsupported);
});
