import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  extractDiagramMetadata, getRenderingBackend, parseRichText, qrCodeReference,
  render, rendererNames, validate,
} from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

test('the reference scanner preserves payload bytes and compatible scale spellings', () => {
  assert.deepEqual(qrCodeReference('qrcode:   Parcel-42*2  '), { source: 'Parcel-42*2  ', scale: 3 });
  assert.deepEqual(qrCodeReference('qrcode  HELLO{scale=.5}'), { source: 'HELLO', scale: .5 });
  assert.deepEqual(qrCodeReference('qrcode:  '), { source: ' ', scale: 3 });
  for (const body of ['QRCODE:parcel', 'qrcode:', 'qrcode:parcel{scale=+2}', 'qrcode:parcel{other=2}']) {
    assert.equal(qrCodeReference(body), undefined);
    assert.equal(parseRichText('<' + body + '>').runs[0].text, '<' + body + '>');
  }
});

test('QR runs carry the explicit caption link and can replay their original payload', () => {
  const caption = 'Ready [[https://example.org/dock{Checklist} <qrcode:PARCEL-42>]]';
  const run = parseRichText(caption).runs.find(row => row.qrcode);
  assert.equal(run.offset, caption.indexOf('<qrcode'));
  assert.equal(run.style.href, 'https://example.org/dock');
  assert.equal(run.style.tooltip, 'Checklist');
  assert.deepEqual(parseRichText(serializeRichRuns([run])).runs[0].qrcode, run.qrcode);
  const blank = parseRichText('<qrcode: >').runs[0];
  assert.deepEqual(parseRichText(serializeRichRuns([blank])).runs[0].qrcode, { source: ' ', scale: 3 });
});

test('compilation distinguishes malformed and oversized QR scales at the authored token', () => {
  const cases = [
    ['0', 'text-syntax'], ['2..0', 'text-syntax'], ['400', 'text-unsupported'],
  ];
  for (const [scale, code] of cases) {
    const source = `Courier -> Portal: Scan <qrcode:PARCEL-42{scale=${scale}}>`;
    const result = validate(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.deepEqual(result.diagnostics[0].location, { line: 1, column: source.indexOf('<qrcode') + 1 });
    assert.ok(result.diagnostics[0].hint);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves the same QR square across text appearance and draws passive links`, async () => {
    const backend = getRenderingBackend(renderer, 'creole');
    assert.equal(backend.text.measure('<qrcode:PARCEL-42>'), 87);
    assert.equal(backend.text.measure('<sup><size:0><color:red><qrcode:PARCEL-42></color></size></sup>'), 87);
    const source = 'Courier -> Portal: <:smile:> [[https://example.org/check <qrcode:PARCEL-42>]]\n' +
      'Portal --> Courier: <qrcode:PARCEL-42>';
    const result = await render(source, { renderer, metadata: true, seed: 81 });
    const document = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const symbols = Array.from(document.getElementsByTagName('use')).filter(element => element.hasAttribute('data-qrcode'));
    assert.equal(symbols.length, 2);
    const id = symbols[0].getAttribute('href');
    assert.equal(id, symbols[1].getAttribute('href'));
    assert.equal(symbols[0].getAttribute('aria-label'), 'PARCEL-42');
    assert.equal(symbols[0].parentNode.getAttribute('href'), 'https://example.org/check');
    assert.match(symbols[0].getAttribute('transform'), /^translate\(-?\d+ -?\d+\) scale\(3 3\)$/);
    assert.equal(symbols[1].parentNode.localName === 'a', false);
    assert.equal(extractDiagramMetadata(result.svg).source, source);
  });
}
