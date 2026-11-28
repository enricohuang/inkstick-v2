import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ArchiveError, createArchiveLibrary, ZipArchiveReader } from '../dist/index.js';
import { zip64Extra, zipRecords } from './fixtures/zip-records.mjs';

const open = (members, options) => new ZipArchiveReader(zipRecords(members, options).bytes);
const source = (reader, name) => reader.read(name)?.toString();
const archiveError = (unsupported, message) => error =>
  error instanceof ArchiveError && error.unsupported === unsupported && message.test(error.message);

test('enumerates and opens a real small archive with forced local ZIP64 sizes', async () => {
  const original = await readFile(new URL('../examples/archive-library/dispatch-zip64.zip', import.meta.url));
  const reader = new ZipArchiveReader(new Uint8Array(original));
  assert.deepEqual(reader.names, ['archive/route.ink']);
  assert.equal(reader.has('archive/route.ink'), true);
  assert.match(source(reader, 'archive/route.ink'), /Carrier -- Manifest/);
});

test('lists members once in original order and returns isolated bytes', () => {
  const original = zipRecords([
    { name: 'leaf.ink', source: 'class Old' }, { name: 'sub/' }, { name: 'next.ink', source: 'class Next' },
    { name: 'leaf.ink', source: 'class Leaf' },
  ]).bytes;
  const reader = new ZipArchiveReader(original);
  original.fill(0);
  assert.deepEqual(reader.names, ['leaf.ink', 'next.ink']);
  assert.ok(Object.isFrozen(reader.names));
  assert.equal(reader.has('sub/'), false);
  assert.equal(reader.read('missing'), undefined);
  reader.read('leaf.ink').fill(0);
  assert.equal(source(reader, 'leaf.ink'), 'class Leaf');
});

test('consumes central ZIP64 values only for sentinel fields and in record order', () => {
  const reader = open([
    { name: 'a.ink', source: 'A', central64: { size: 1, compressed: 1, offset: 0, disk: 0 } },
    { name: 'b.ink', source: 'B', central64: { offset: 36, disk: 0 } },
  ]);
  assert.equal(source(reader, 'a.ink'), 'A');
  assert.equal(source(reader, 'b.ink'), 'B');
});

test('reads a ZIP64 directory footer with a prefix and a variable record length', () => {
  const reader = open([{ name: 'module.ink', source: 'class Dispatch', local64: true }], {
    prefix: 'stub', zip64: { extension: 'metadata extra' }, comment: 'zip64',
  });
  assert.deepEqual(reader.names, ['module.ink']);
  assert.equal(source(reader, 'module.ink'), 'class Dispatch');
});

test('reads optional signatures and 64-bit streamed descriptors for ZIP32 and ZIP64 footers', () => {
  const reader = open([
    { name: 'signed.ink', source: 'class Signed', local64: true, descriptor: 'signed', method: 8 },
    { name: 'unsigned.ink', source: 'class Unsigned', local64: true, descriptor: 'unsigned' },
  ], { zip64: {} });
  assert.equal(source(reader, 'signed.ink'), 'class Signed');
  assert.equal(source(reader, 'unsigned.ink'), 'class Unsigned');
  const broken = open([{ name: 'a', source: 'A', local64: true, descriptor: 'unsigned', descriptorCrc: 0 }]);
  assert.throws(() => broken.read('a'), archiveError(false, /invalid data descriptor/));
});

test('validates locator signature, wide record length and ZIP64 disk count', () => {
  const fixture = () => zipRecords([{ name: 'input.ink' }], { zip64: {} }).bytes;
  const missing = fixture();
  missing.writeUInt32LE(0, missing.length - 42);
  assert.throws(() => new ZipArchiveReader(missing), archiveError(false, /missing its ZIP64 locator/));
  const length = fixture();
  length.writeBigUInt64LE(43n, length.length - 98 + 4);
  assert.throws(() => new ZipArchiveReader(length), archiveError(false, /invalid ZIP64 end record/));
  assert.throws(() => open([{ name: 'input.ink' }], { zip64: { disks: 2 } }),
    archiveError(true, /Split ZIP64 archives/));
  assert.throws(() => open([{ name: 'input.ink' }], { zip64: { disk: 1 } }),
    archiveError(true, /Split ZIP64 archives/));
});

test('requires the ZIP64 extra fields where sizes or directory positions use sentinels', () => {
  assert.throws(() => open([{ name: 'a', central64: { size: 0 }, omitZip64Extra: true }]),
    archiveError(false, /ZIP64 member metadata is incomplete/));
  const local = open([{ name: 'a', local64: true, localExtra: zip64Extra([[0, 8]]) }]);
  assert.throws(() => local.read('a'), archiveError(false, /local ZIP64 sizes are incomplete/));
});

test('keeps out-of-range 64-bit fields distinct from malformed metadata', () => {
  const oversize = BigInt(Number.MAX_SAFE_INTEGER) + 1n;
  assert.throws(() => open([{ name: 'a', central64: { compressed: oversize } }]),
    archiveError(true, /ZIP64 member exceeds the supported resource range/));
  assert.throws(() => open([{ name: 'a' }], { zip64: { reported: oversize } }),
    archiveError(true, /ZIP64 value exceeds the supported resource range/));
  const local = open([{ name: 'a', local64: true, localExtra: zip64Extra([[oversize, 8], [0, 8]]) }]);
  assert.throws(() => local.read('a'), archiveError(true, /local ZIP64 size exceeds the supported range/));
  const stream = zipRecords([{ name: 'a', source: 'A', local64: true, descriptor: 'unsigned' }]);
  stream.bytes.writeBigUInt64LE(oversize, stream.offsets[0].descriptor + 4);
  assert.throws(() => new ZipArchiveReader(stream.bytes).read('a'),
    archiveError(true, /ZIP64 value exceeds the supported resource range/));
  assert.throws(() => open([{ name: 'a', central64: { disk: 1 } }]), archiveError(true, /Split archive members/));
});

test('retains the immutable lazy library API when given a ZIP64 archive', () => {
  const { bytes } = zipRecords([{ name: 'entry.ink', source: 'class Route', local64: true }], { zip64: {} });
  const library = createArchiveLibrary(bytes, { id: 'workflow.jar' });
  bytes.fill(0);
  const request = { target: 'entry.ink', location: { line: 1, column: 1 } };
  assert.deepEqual(library.include(request), { id: 'archive:///workflow.jar/entry.ink', source: 'class Route' });
  library.image({ source: 'entry.ink' }).data.fill(0);
  assert.equal(library.include(request).source, 'class Route');
});

test('requires real bytes for the directly constructed reader', () => {
  assert.throws(() => new ZipArchiveReader('archive'), /Archive data must be bytes/);
  assert.throws(() => new ZipArchiveReader(new Uint8Array()), archiveError(false, /no complete ZIP end record/));
});
