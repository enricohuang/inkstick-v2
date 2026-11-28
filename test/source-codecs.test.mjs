import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import {
  decodePlantUmlSource, encodePlantUmlSource, ImageMetadataError, maxMetadataBytes, plantUmlSourceEncodings,
} from '../dist/index.js';

const transport = '\uFEFFparticipant "Équipe 🔑" as desk\r\ndesk -> cab: 確認\r\n';

const hasCode = code => error => error instanceof ImageMetadataError && error.code === code;

test('each codec round-trips BOM, CRLF, multibyte text, and empty input exactly', () => {
  for (const encoding of plantUmlSourceEncodings)
    for (const source of [transport, ''])
      assert.equal(decodePlantUmlSource(encodePlantUmlSource(source, encoding)), source);
});

test('raw Deflate decodes the published PlantUML token, explicit ~0 and unpadded tails', () => {
  const token = 'Syp9J4vLqBLJSCfFib9mB2t9ICqhoKnEBCdCprC8IYqiJIqkuGBAAUW2rO0LOr5LN92VLvpA1G00';
  const source = 'Alice -> Bob: Authentication Request\nBob --> Alice: Authentication Response\n';
  assert.equal(decodePlantUmlSource(token), source);
  assert.equal(decodePlantUmlSource('~0' + token), source);
  const padded = encodePlantUmlSource('abc');
  assert.ok(padded.endsWith('0'));
  assert.equal(decodePlantUmlSource(padded.slice(0, -1)), 'abc');
});

test('legacy zlib tokens can omit their prefix while explicitly raw tokens cannot', () => {
  const token = encodePlantUmlSource(transport, 'zlib');
  assert.equal(token.slice(0, 2), '~1');
  assert.equal(decodePlantUmlSource(token.slice(2)), transport);
  assert.throws(() => decodePlantUmlSource('~0' + token.slice(2)), hasCode('metadata-malformed'));
});

test('hex input accepts either case and requires even, well-formed UTF-8 octets', () => {
  assert.equal(encodePlantUmlSource('é', 'hex'), '~hc3a9');
  assert.equal(decodePlantUmlSource('~hC3A9'), 'é');
  for (const token of ['~h0', '~hxx', '~hc3', '~hff'])
    assert.throws(() => decodePlantUmlSource(token), hasCode('metadata-malformed'));
});

test('unsupported prefixes and encodings have a distinct diagnostic from corrupted tokens', () => {
  for (const token of ['~x00', '~'])
    assert.throws(() => decodePlantUmlSource(token), hasCode('metadata-unsupported'));
  assert.throws(() => encodePlantUmlSource('start', 'other'), hasCode('metadata-unsupported'));
  for (const token of ['', 'X', 'a b', 'abc=', '00', '~0'])
    assert.throws(() => decodePlantUmlSource(token), hasCode('metadata-malformed'));
});

test('preflight and inflation both enforce the byte bound', () => {
  assert.throws(() => encodePlantUmlSource('é'.repeat(maxMetadataBytes / 2 + 1)), hasCode('metadata-limit'));
  assert.throws(() => decodePlantUmlSource('0'.repeat(maxMetadataBytes * 2 + 3)), hasCode('metadata-limit'));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const framing = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const compressed = deflateRawSync(Buffer.alloc(maxMetadataBytes + 1, 65));
  const token = compressed.toString('base64').replace(/=/g, 'A')
    .replace(/./g, letter => framing[alphabet.indexOf(letter)]);
  assert.throws(() => decodePlantUmlSource(token), hasCode('metadata-limit'));
});
