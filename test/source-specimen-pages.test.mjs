import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, fontFamily, renderSvg } from '@inkstick/core';

test('font pages display bundled and captured families with the same sample', async () => {
  const face = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
  const fonts = { 'Parcel Mono': fontFamily([face]) };
  const result = compileText('listfonts Departure 15', { fonts });
  assert.ok(result.ok);
  const rows = result.input.notices[0].text;
  for (const family of ['diagram', 'mono', 'Parcel Mono']) assert.match(rows, new RegExp(`<font name="${family}">Departure 15</font>`));
  assert.match(await renderSvg(result.input), /Departure 15/);
  assert.equal(compileText('listfonts ' + 'x'.repeat(1001)).diagnostics[0].code, 'text-unsupported');
});

test('sprite pages draw captured sprites and produce a useful empty state', async () => {
  const source = await readFile(new URL('../examples/source-sprite-list.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.ok(result.ok);
  assert.equal(result.input.title, 'Available sprites');
  assert.deepEqual(Object.keys(result.input.sprites), ['gate']);
  assert.match(await renderSvg(result.input), /gate/);
  assert.match(compileText('listsprite').input.notices[0].text, /No sprites/);
});

test('the RGB palette retains its first swatch and rejects malformed arguments', async () => {
  const result = compileText('colors #4682B4');
  assert.ok(result.ok);
  assert.equal(result.input.notices[0].text.split('\n').length, 19);
  assert.match(result.input.notices[0].text.split('\n')[0], /^<#4682b4>\|/);
  assert.match(await renderSvg(result.input), /#4682b4/i);
  const error = compileText('colors dark blue').diagnostics[0];
  assert.equal(error.code, 'text-syntax');
  assert.equal(error.location.column, 8);
});
