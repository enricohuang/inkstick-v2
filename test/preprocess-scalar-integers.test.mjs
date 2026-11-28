import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import {
  extractDiagramMetadata, parseText, preprocessText, preprocessingCapabilities, render, renderPng,
} from '@inkstick/core';
import { readPngChunks } from '../dist/png-chunks.js';

const example = await readFile(new URL('../examples/preprocess-device-code.ink', import.meta.url), 'utf8');
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('remainder preserves the sign of the dividend and authored integer provenance', () => {
  assert.equal(expand('%mod(-17,5) %mod(17,-5) %mod(-10,5) %mod("17",5)'), '-2 2 0 0');
  assert.equal(expand('!$values={"input":17}\n%mod($values.input,5) %mod(%intval($values.input),5)'), '0 2');
  const result = preprocessText('A -> B: %mod(49,"7")');
  assert.equal(result.diagnostics[0].message, 'Division by zero.');
  assert.equal(result.diagnostics[0].location.column, 9);
});

test('decimal conversion prints the unsigned 32-bit value in lowercase', () => {
  assert.equal(expand('%dec2hex(-1) %dec2hex(-2147483648) %dec2hex(2147483647)'), 'ffffffff 80000000 7fffffff');
  assert.equal(expand('%dec2hex("12") %dec2hex(%str2json("12")) %dec2hex(%intval("１２"))'), '0 0 c');
});

test('signed hexadecimal accepts mixed decimal scripts and fullwidth letters', () => {
  assert.equal(expand('%hex2dec("Ｆb") %hex2dec("+a٢") %hex2dec("-８０００００００")'), '251 162 -2147483648');
  assert.equal(expand('%hex2dec("80000000") %hex2dec("0xff") %hex2dec("-") %hex2dec(" F") %hex2dec("𝟜")'), '0 0 0 0 0');
});

test('character functions use a full code point and retain the native NUL fallback', () => {
  assert.equal(expand('%chr(129517) %ord("🧭 route") %ord("")'), '🧭 129517 0');
  assert.equal(expand('%chr(1114111)').codePointAt(0), 0x10ffff);
  assert.equal(expand('%chr(-1)%chr(1114112)%chr("65")%chr(%str2json("65"))'), '\0\0\0\0');
  assert.equal(expand('%ord(%chr(55296))'), '55296');
});

test('SVG and PNG preserve canonical controls and omit NUL from visible text and PNG companion', async () => {
  const source = 'A -> B: Here%chr(0)%chr(1)Now';
  const expected = parseText(source);
  assert.equal(expected.events[0].label, 'Here\0\x01Now');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const graphic = await render(source, { renderer, metadata: true });
    assert.match(graphic.svg, /HereNow/);
    assert.doesNotMatch(graphic.svg, /[\u0000\u0001]/);
    const xml = new DOMParser().parseFromString(graphic.svg, 'image/svg+xml');
    assert.equal(xml.documentElement.localName, 'svg');
    const record = extractDiagramMetadata(graphic.svg);
    assert.equal(record.source, source);
    assert.match(record.expandedSource, /Here\u0000\u0001Now/);
    assert.deepEqual(record.model, expected);
    const png = await renderPng(source, { renderer, metadata: true });
    const keys = [...readPngChunks(png)].filter(chunk => chunk.type === 'iTXt')
      .map(chunk => chunk.data.subarray(0, chunk.data.indexOf(0)).toString());
    assert.ok(keys.includes('inkstick'));
    assert.ok(!keys.includes('plantuml'));
    assert.deepEqual(extractDiagramMetadata(png).model, expected);
  }
});

test('the example exposes the same integer and character values in both renderers', async () => {
  const diagram = parseText(example);
  assert.deepEqual(diagram.events.map(event => event.label), ['Inspect bank f, group H', 'Confirm group code 72']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(example, { renderer })).svg, (await render(diagram, { renderer })).svg);
  }
  for (const name of ['%mod', '%dec2hex', '%hex2dec', '%chr', '%ord'])
    assert.ok(preprocessingCapabilities.builtins.includes(name));
});

test('the CLI compiles the same scalar captions and emits recoverable PNG metadata', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const compiled = execFileSync(process.execPath, [cli, 'compile', '-'], { input: example });
  assert.deepEqual(JSON.parse(compiled), parseText(example));
  const control = 'A -> B: Bay%chr(0)7';
  const png = execFileSync(process.execPath, [cli, 'render', '-', '--format', 'png', '--metadata'], { input: control });
  assert.deepEqual(extractDiagramMetadata(png).model, parseText(control));
});
