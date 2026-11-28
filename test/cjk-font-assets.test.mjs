import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { create } from 'fontkit';

const directory = new URL('../assets/fonts/cjk/', import.meta.url);
const manifestFile = new URL('manifest.json', directory);
const provenance = JSON.parse(await readFile(new URL('../third_party/xiaolai/provenance.json', import.meta.url), 'utf8'));
const data = await readFile(manifestFile);
const manifest = JSON.parse(data.toString());
const digest = buffer => createHash('sha256').update(buffer).digest('hex');

test('pins the manifest, source font and full upstream license', async () => {
  const license = await readFile(new URL('../'+provenance.license.file,import.meta.url));
  assert.equal(digest(license),provenance.license.sha256);
  assert.match(license.toString(),/LXGW/);
  assert.match(license.toString(),/Nozomi Seto/);
  assert.match(license.toString(),/SIL OPEN FONT LICENSE Version 1.1/);
  assert.equal(manifest.schemaVersion,1);
  assert.equal(manifest.sourceSha256,provenance.original.sha256);
  assert.equal(digest(data),provenance.derivative.manifestSha256);
});

test('verifies all mapped Unicode blocks and their actual subset bytes', async () => {
  const chunks = Object.entries(manifest.chunks);
  assert.equal(chunks.length,provenance.derivative.subsets);
  assert.equal(manifest.characters,provenance.derivative.mappedCodepoints);
  assert.deepEqual((await readdir(directory)).sort(), ['manifest.json', ...chunks.map(([,value])=>value.file)].sort());
  const totals = await Promise.all(chunks.map(async ([block, entry]) => {
    const expected = Number.parseInt(block,16);
    assert.equal(entry.file,block+'.ttf');
    assert.ok(entry.codepoints.length > 0);
    assert.ok(entry.codepoints.every((code,index)=>code >>> 8 === expected && (index===0 || code>entry.codepoints[index-1])));
    const bytes = await readFile(new URL(entry.file,directory));
    assert.equal(bytes.length,entry.bytes);
    assert.equal(digest(bytes),entry.sha256);
    return {characters:entry.codepoints.length, bytes:bytes.length};
  }));
  assert.equal(totals.reduce((sum,row)=>sum+row.characters,0),manifest.characters);
  assert.equal(totals.reduce((sum,row)=>sum+row.bytes,0),provenance.derivative.fontBytes);
});

test('Fontkit opens actual Han, Kana and Hangul glyphs from the renamed faces', async () => {
  for (const char of ['庫','カ','재']) {
    const code = char.codePointAt(0);
    const block = (code >>> 8).toString(16).padStart(4,'0');
    const subset = manifest.chunks[block];
    assert.ok(subset.codepoints.includes(code));
    const font = create(await readFile(new URL(subset.file,directory)));
    assert.equal(font.familyName,'Inkstick CJK '+block.toUpperCase());
    assert.ok(font.hasGlyphForCodePoint(code));
    assert.ok(font.glyphForCodePoint(code).advanceWidth > 0);
    assert.ok(manifest.sharedCodepoints.every(point=>font.hasGlyphForCodePoint(point)));
  }
});
