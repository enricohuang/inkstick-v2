import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  compileText, extractDiagramMetadata, getRenderingBackend, parseRichText, qrCodeReference,
  render, rendererNames, renderText, validate,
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

test('Class member syntax keeps punctuation and modifier-like text inside its QR payload', async () => {
  const source = 'class Dispatch {\n' +
    '  receipt : <qrcode:(parcel)=42>\n' +
    '  token : <qrcode:parcel=42[x]> [0..1] = fallback\n' +
    '  lookup(code: <qrcode:(box)=7>)\n' +
    '  {static} literal : <qrcode:parcel{abstract}>\n' +
    '  <qrcode:dispatch(42)=A>\n' +
    '}';
  const result = compileText(source);
  assert.equal(result.ok, true);
  const [dispatch] = result.input.nodes;
  assert.deepEqual(dispatch.attributes, [
    { name: 'receipt', type: '<qrcode:(parcel)=42>' },
    { name: 'token', type: '<qrcode:parcel=42[x]>', multiplicity: '0..1', value: 'fallback' },
    { name: 'literal', type: '<qrcode:parcel{abstract}>', static: true },
    { name: '<qrcode:dispatch(42)=A>' },
  ]);
  assert.deepEqual(dispatch.operations, [{ name: 'lookup', parameters: ['code: <qrcode:(box)=7>'] }]);
  assert.deepEqual(result.sourceMap['nodes.0.attributes.1.multiplicity'], {
    line: 3, column: source.split('\n')[2].indexOf('[0..1]') + 2,
  });
  assert.match((await render(source)).svg, /aria-label="\(parcel\)=42"/);
});

test('terminal outputs retain QR payloads as readable text alongside captions', async () => {
  const source = 'Courier -> Portal: Scan <qrcode:PARCEL-42>';
  for (const format of ['atxt', 'utxt']) {
    const artifact = await renderText(source, { format });
    assert.match(artifact.text, /Scan \[QR: PARCEL-42\]/);
    assert.equal(artifact.model.events[0].label, 'Scan <qrcode:PARCEL-42>');
  }
});

test('quoted Class and participant declarations recover QR payload quotes in both alias orders', async () => {
  const label = 'Scan <qrcode:"parcel"=42>';
  for (const keyword of ['class', 'participant']) {
    for (const declaration of [`"${label}" as Dock`, `Dock as "${label}"`]) {
      const source = keyword + ' ' + declaration;
      const result = compileText(source);
      assert.equal(result.ok, true);
      const node = result.input.type === 'class' ? result.input.nodes[0] : result.input.participants[0];
      assert.equal(node.id, 'Dock');
      assert.equal(node.label, label);
      const drawing = new DOMParser().parseFromString((await render(source)).svg, 'image/svg+xml');
      const symbol = Array.from(drawing.getElementsByTagName('use')).find(element => element.hasAttribute('data-qrcode'));
      assert.equal(symbol.getAttribute('aria-label'), '"parcel"=42');
    }
  }
});

test('quoted QR errors keep the physical opening token after the alias and inner quotes', () => {
  const caption = 'Scan <qrcode:"parcel"=42{scale=0}>';
  for (const keyword of ['class', 'participant']) {
    for (const declaration of [`"${caption}" as Dock`, `Dock as "${caption}"`]) {
      const source = keyword + ' ' + declaration;
      const result = validate(source);
      assert.equal(result.ok, false);
      assert.equal(result.diagnostics[0].code, 'text-syntax');
      assert.deepEqual(result.diagnostics[0].location, { line: 1, column: source.indexOf('<qrcode') + 1 });
    }
  }
});
