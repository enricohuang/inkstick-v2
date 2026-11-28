import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { z } from 'zod';
import { fontFace, fontFamily, FontAssetError, FontFaceSchema, FontFamilySchema, FontsSchema } from '@inkstick/core';

const kalam = await readFile(new URL('../assets/fonts/Kalam-Regular.ttf', import.meta.url));
const fixture = await readFile(new URL('./fixtures/fonts/sample-catalog.otf', import.meta.url));
const normal = fontFace(kalam);
const italic = fontFace(fixture);
const family = { faces: [normal, italic] };

function entry(bytes, tag) {
  const count = bytes.readUInt16BE(4);
  for (let start = 12; start < 12 + count * 16; start += 16) {
    if (bytes.toString('ascii',start,start + 4) === tag) return start;
  }
  throw new Error('Fixture missing its '+tag+' table');
}

test('captures the exact original TTF or CFF bytes as padded base64', () => {
  assert.deepEqual(Buffer.from(normal.data,'base64'),kalam);
  assert.deepEqual(Buffer.from(italic.data,'base64'),fixture);
});

test('infers upright regular from the bundled face and a distinct italic weight from the new CFF face', () => {
  assert.deepEqual([normal.weight,normal.italic],[400,false]);
  assert.deepEqual([italic.weight,italic.italic],[650,true]);
});

test('allows explicit face descriptors without changing bytes', () => {
  assert.deepEqual(fontFace(fixture,{weight:500,italic:false}),{...italic,weight:500,italic:false});
});

test('provides defaults in authored snapshots independent of metadata inference', () => {
  assert.deepEqual(FontFaceSchema.parse({data:italic.data}),{...italic,weight:400,italic:false});
});

test('keeps embedded copyright and license records when making a family', () => {
  const capture = fontFamily([kalam,fixture]);
  assert.deepEqual(capture.faces,family.faces);
  assert.match(capture.license,/Copyright 2026 Inkstick contributors/);
  assert.match(capture.license,/Distributed under the Inkstick project MIT License/);
  assert.match(capture.license,/SIL Open Font License/i);
});

test('accepts an explicit license and distribution source', () => {
  const capture = fontFamily([normal],{license:'Copyright Verified.',source:'Example distribution'});
  assert.deepEqual(capture,{faces:[normal],license:'Copyright Verified.',source:'Example distribution'});
});

test('rejects a repeated weight and italic pair with a located schema issue', () => {
  const result = FontFamilySchema.safeParse({faces:[normal,{...italic,weight:400,italic:false}]});
  assert.equal(result.success,false);
  assert.deepEqual(result.error.issues[0].path,['faces',1]);
});

test('requires at least one face and permits up to eighteen distinct pairs', () => {
  assert.equal(FontFamilySchema.safeParse({faces:[]}).success,false);
  const all = Array.from({length:18},(_,index)=>({...normal,weight:100+(index%9)*100,italic:index>=9}));
  assert.equal(FontFamilySchema.safeParse({faces:all}).success,true);
  assert.equal(FontFamilySchema.safeParse({faces:[...all,italic]}).success,false);
});

test('enforces explicit font names and prevents collisions with backend references', () => {
  for (const key of ['mono','Diagram',' Catalog','Other\nName','<face>']) {
    assert.equal(FontsSchema.safeParse({[key]:family}).success,false,key);
  }
  assert.equal(FontsSchema.safeParse({Catalog:family,catalog:family}).success,false);
  assert.deepEqual(FontsSchema.parse({'Catalog Serif':family}),{'Catalog Serif':family});
});

test('enforces decoded bytes of the registry even when a snapshot is reused', () => {
  const padded = Buffer.alloc(13_000_000);
  fixture.copy(padded);
  const face = fontFace(padded);
  const result = FontsSchema.safeParse(Object.fromEntries(Array.from({length:5},(_,index)=>['Sample '+index,{faces:[face]}])));
  assert.equal(result.success,false);
  assert.ok(result.error.issues.some(row=>row.message.includes('64000000')));
});

test('accepts 64 explicitly supplied families and rejects a sixty-fifth', () => {
  const catalog = Object.fromEntries(Array.from({length:64},(_,i)=>['Name '+i,family]));
  assert.equal(FontsSchema.safeParse(catalog).success,true);
  assert.equal(FontsSchema.safeParse({...catalog,Extra:family}).success,false);
});

test('rejects noncanonical encodings including line breaks, URL-safe and unpadded base64', () => {
  for (const data of [normal.data+'\n','YQ','-___']) {
    const result = FontFaceSchema.safeParse({data});
    assert.equal(result.success,false);
    assert.match(result.error.issues[0].message,/canonical Base64/);
  }
});

test('classifies unsupported font containers and variable faces', () => {
  for (const header of ['ttcf','wOFF','wOF2']) {
    const bytes = Buffer.alloc(12);
    bytes.write(header,0,4,'ascii');
    assert.throws(()=>fontFace(bytes),error=>error instanceof FontAssetError && error.unsupported);
  }
  const variable = Buffer.from(fixture);
  variable.write('fvar',entry(variable,'post'),4,'ascii');
  assert.throws(()=>fontFace(variable),error=>error instanceof FontAssetError && error.unsupported);
});

test('checks a source buffer before encoding if it exceeds the per-face budget', () => {
  assert.throws(()=>fontFace(new Uint8Array(16_000_001)),error=>error instanceof FontAssetError && error.unsupported);
});

test('rejects duplicate or out-of-range entries in the table directory', () => {
  const duplicate = Buffer.from(fixture), outside = Buffer.from(fixture);
  duplicate.write('head',entry(duplicate,'name'),4,'ascii');
  outside.writeUInt32BE(outside.length + 1,entry(outside,'name') + 8);
  for (const bytes of [duplicate,outside]) {
    assert.throws(()=>fontFace(bytes),error=>error instanceof FontAssetError && !error.unsupported);
  }
});

test('bounds both name strings and language tags inside their own table', () => {
  const badName = Buffer.from(fixture), badLanguage = Buffer.from(fixture);
  const start = (bytes) => bytes.readUInt32BE(entry(bytes,'name') + 8);
  badName.writeUInt16BE(0xffff,start(badName)+16);
  badLanguage.writeUInt16BE(1,start(badLanguage));
  assert.throws(()=>fontFace(badName),/string storage/);
  assert.throws(()=>fontFace(badLanguage),/language tags/);
});

test('publishes input shapes and defaults in the SDK schema', () => {
  const schemas = z.toJSONSchema(FontsSchema,{io:'input'});
  assert.equal(schemas.$defs.Fonts.additionalProperties.$ref,'#/$defs/FontFamily');
  assert.equal(schemas.$defs.FontFamily.properties.faces.maxItems,18);
  assert.equal(schemas.$defs.FontFace.properties.weight.default,400);
  assert.equal(schemas.$defs.FontFace.properties.italic.default,false);
});

test('keeps registry values equivalent after serialization and SDK validation', () => {
  const registry = {'Review Heading':fontFamily([normal,italic],{source:'Original fixture'})};
  assert.deepEqual(FontsSchema.parse(JSON.parse(JSON.stringify(registry))),registry);
});
