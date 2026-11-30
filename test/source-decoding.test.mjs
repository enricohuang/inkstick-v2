import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceDecoder, parseText, SourceDecodingError } from '@inkstick/core';

test('the SDK decodes strict encodings before compact text compilation', () => {
  const latin = createSourceDecoder(' ISO_8859-1 ');
  const source = latin(Buffer.from('title Colis reçu\nclass Dispatch', 'latin1'), 'dispatch.ink');
  assert.equal(parseText(source).title, 'Colis reçu');
  assert.equal(latin(Uint8Array.of(0x80), 'dispatch.ink'), '\x80');
  const windowsBytes = Uint8Array.of(0x80, 0x2d, 0xe9);
  assert.equal(createSourceDecoder('windows-1252')(windowsBytes, 'dispatch.ink'),
    new TextDecoder('windows-1252', { fatal: true, ignoreBOM: true }).decode(windowsBytes));
  assert.equal(createSourceDecoder('Shift_JIS')(Uint8Array.of(0x93, 0xfa, 0x96, 0x7b), 'dispatch.ink'), '日本');
  const utf8 = createSourceDecoder();
  const withMark = utf8(Buffer.from('\uFEFFtitle 東京\nclass Dock'), 'dock.ink');
  assert.equal(withMark[0], '\uFEFF');
  assert.equal(parseText(withMark).title, '東京');
});

test('UTF-16 follows the byte order mark and defaults to big endian', () => {
  const decode = createSourceDecoder('UTF-16');
  const big = Uint8Array.of(0x00, 0x5a, 0xd8, 0x3d, 0xdc, 0xe6);
  const little = Uint8Array.of(0xff, 0xfe, 0x5a, 0x00, 0x3d, 0xd8, 0xe6, 0xdc);
  assert.equal(decode(big, 'big.ink'), 'Z📦');
  assert.equal(decode(Uint8Array.of(0xfe, 0xff, ...big), 'big-bom.ink'), 'Z📦');
  assert.equal(decode(little, 'little-bom.ink'), 'Z📦');
  assert.equal(createSourceDecoder('UTF-16LE')(little, 'explicit.ink'), '\uFEFFZ📦');
});

test('malformed bytes report their physical file and leave the decoder usable', () => {
  for (const [charset, bytes] of [['utf-8', [0xc0, 0xaf]], ['us-ascii', [0x80]], ['utf-16', [0xd8, 0x3d]]]) {
    const decode = createSourceDecoder(charset);
    assert.throws(() => decode(Uint8Array.from(bytes), 'bad.ink'), error => {
      assert.ok(error instanceof SourceDecodingError);
      assert.equal(error.diagnostic.code, 'source-encoding');
      assert.deepEqual(error.diagnostic.location, { line: 1, column: 1, file: 'bad.ink' });
      assert.match(error.diagnostic.hint, /actual source charset/);
      return true;
    });
    assert.equal(decode(Uint8Array.from(charset === 'utf-16' ? [0, 65] : [65]), 'good.ink'), 'A');
  }
  assert.throws(() => createSourceDecoder('not-a-charset'), { name: 'SourceDecodingError', message: /Unknown or unavailable/ });
});
