import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ArchiveError, archiveLimits, createArchiveLibrary, parseText, preprocessText } from '../dist/index.js';
import { unicodePathExtra, zipRecords } from './fixtures/zip-records.mjs';

const location = { line: 1, column: 1 };
const include = (library, target, from) => library.include({ target, from, location });
const open = (members, options) => createArchiveLibrary(zipRecords(members, options).bytes, { id: 'kit.jar' });
const archiveError = (unsupported, message) => error =>
  error instanceof ArchiveError && error.unsupported === unsupported && message.test(error.message);

test('reads independent stored and Deflate example members with archive-relative includes', async () => {
  const bytes = await readFile(new URL('../examples/archive-library/dispatch.zip', import.meta.url));
  const library = createArchiveLibrary(bytes, { id: 'dispatch.zip' });
  const model = parseText('!include dispatch/route.ink', { include: library.include });
  assert.deepEqual(model.nodes.map(node => node.id), ['Route', 'Label']);
  assert.equal(model.edges.length, 1);
  const expanded = preprocessText('!include dispatch/route.ink', { include: library.include });
  assert.equal(expanded.ok, true);
  assert.equal(expanded.value.lines[1].location.file, 'archive:///dispatch.zip/dispatch/labels.ink');
});

test('snapshots input and returns an independent copy of each binary lookup', () => {
  const { bytes } = zipRecords([{ name: 'mark.dat', source: [20, 40, 60] }]);
  const library = createArchiveLibrary(bytes, { id: 'icons.zip' });
  assert.equal(library.bytes, bytes.length);
  assert.ok(Object.isFrozen(library));
  bytes.fill(0);
  const first = library.image({ source: 'mark.dat' });
  first.data.fill(0);
  assert.deepEqual(library.image({ source: first.id }), {
    id: 'archive:///icons.zip/mark.dat',
    data: Buffer.from([20, 40, 60]),
  });
});

test('preserves literal duplicate and Unicode member identities', () => {
  const library = open([
    { name: 'work/#é +.ink', flags: 0x800, source: 'class Earlier' },
    { name: 'work/#é +.ink', flags: 0x800, source: 'class Later' },
    { name: 'a/../literal.ink', source: 'class Literal' },
    { name: 'fallback.ink', source: 'class Fallback' },
    { name: 'work/', source: '' },
  ]);
  const named = include(library, 'work/#é +.ink');
  assert.deepEqual(named, { id: 'archive:///kit.jar/work/%23%C3%A9%20%2B.ink', source: 'class Later' });
  assert.deepEqual(include(library, named.id), named);
  assert.equal(include(library, 'a/../literal.ink').source, 'class Literal');
  assert.equal(include(library, 'x/../fallback.ink').source, 'class Fallback');
  assert.equal(include(library, 'work/'), undefined);
});

test('honors the Unicode Path CRC and the general-purpose UTF-8 flag', () => {
  const library = open([
    { name: 'ascii.ink', extra: unicodePathExtra('ascii.ink', 'réunion.ink'), source: 'class Unicode' },
    { name: 'other.ink', extra: unicodePathExtra('different.ink', 'équipe.ink'), source: 'class Fallback' },
    { name: 'sûr.ink', flags: 0x800, extra: unicodePathExtra('sûr.ink', 'incorrect.ink'), source: 'class Flag' },
  ]);
  assert.equal(include(library, 'réunion.ink').source, 'class Unicode');
  assert.equal(include(library, 'ascii.ink'), undefined);
  assert.equal(include(library, 'other.ink').source, 'class Fallback');
  assert.equal(include(library, 'sûr.ink').source, 'class Flag');
  assert.equal(include(library, 'incorrect.ink'), undefined);
});

test('accepts signed and unsigned ZIP32 data descriptors', () => {
  const library = open([
    { name: 'streamed.ink', descriptor: 'signed', method: 8, source: 'class Compressed' },
    { name: 'raw.ink', descriptor: 'unsigned', source: 'class Stored' },
    { name: 'empty.ink', descriptor: 'unsigned' },
  ]);
  assert.equal(include(library, 'streamed.ink').source, 'class Compressed');
  assert.equal(include(library, 'raw.ink').source, 'class Stored');
  assert.equal(include(library, 'empty.ink').source, '');
});

test('matches the central directory behind a prefix, signature and ZIP comment', () => {
  const library = open([{ name: 'stub.ink', source: 'class Stub' }], {
    prefix: 'stub header bytes', comment: 'PK\u0005\u0006 comment', centralSignature: 'signature bytes',
  });
  assert.equal(include(library, 'stub.ink').source, 'class Stub');
});

test('uses a supplied source decoder once without sharing mutable input', () => {
  const { bytes } = zipRecords([{ name: 'label.ink', source: [0xe9] }]);
  const calls = [];
  const library = createArchiveLibrary(bytes, { id: 'space name.zip', decode: (member, id) => {
    calls.push([member[0], id]);
    member[0] = 0;
    return 'class Équipe';
  } });
  const entry = include(library, 'label.ink');
  assert.equal(entry.source, 'class Équipe');
  assert.deepEqual(include(library, entry.id), entry);
  assert.deepEqual(calls, [[0xe9, 'archive:///space%20name.zip/label.ink']]);
  assert.equal(library.image({ source: 'label.ink' }).data[0], 0xe9);
  const standard = createArchiveLibrary(bytes, { id: 'utf8.zip' });
  assert.throws(() => include(standard, 'label.ink'), archiveError(false, /not UTF-8 source text/));
});

test('returns misses for other origins and defers malformed archive errors to member lookup', () => {
  const library = createArchiveLibrary(new Uint8Array(), { id: 'broken.zip' });
  for (const name of ['<built-in>', '/tmp/file.ink', 'https://example.org/file.ink', 'archive:///other.zip/a.ink']) {
    assert.equal(include(library, name), undefined, name);
  }
  assert.throws(() => include(library, 'relative.ink'), archiveError(false, /no complete ZIP end record/));
  assert.equal(include(open([]), 'missing.ink'), undefined);
});

test('reports changed local headers, CRC and data descriptors independently', () => {
  const badHeader = zipRecords([{ name: 'form.ink', source: 'class Form' }]);
  badHeader.bytes.writeUInt16LE(8, badHeader.offsets[0].local + 8);
  assert.throws(() => include(createArchiveLibrary(badHeader.bytes, { id: 'header.zip' }), 'form.ink'),
    archiveError(false, /headers disagree/));
  const badCrc = zipRecords([{ name: 'form.ink', source: 'class Form' }]);
  badCrc.bytes[badCrc.offsets[0].content] ^= 1;
  assert.throws(() => include(createArchiveLibrary(badCrc.bytes, { id: 'crc.zip' }), 'form.ink'),
    archiveError(false, /invalid expanded size or CRC/));
  const badDescriptor = open([{ name: 'form.ink', source: 'class Form', descriptor: 'signed', descriptorCrc: 0 }]);
  assert.throws(() => include(badDescriptor, 'form.ink'), archiveError(false, /invalid data descriptor/));
});

test('checks central paths, local ranges and strict UTF-8', () => {
  assert.throws(() => include(open([{ name: [0xff] }]), 'miss'), archiveError(false, /member name is not valid UTF-8/));
  assert.throws(() => include(open([{ name: 'has\0nul.ink' }]), 'miss'), archiveError(false, /require at least one character/));
  const { bytes, directory } = zipRecords([{ name: 'form.ink' }]);
  bytes.writeUInt32LE(directory, directory + 42);
  assert.throws(() => include(createArchiveLibrary(bytes, { id: 'range.zip' }), 'form.ink'),
    archiveError(false, /invalid record range/));
});

test('distinguishes unsupported encryption, compression and split records', () => {
  assert.throws(() => include(open([{ name: 'form.ink', flags: 1 }]), 'form.ink'),
    archiveError(true, /Encrypted archive members/));
  assert.throws(() => include(open([{ name: 'form.ink', method: 12 }]), 'form.ink'),
    archiveError(true, /compression method 12/));
  assert.throws(() => include(open([{ name: 'form.ink' }], { disk: 1 }), 'form.ink'),
    archiveError(true, /Split\/multi-disk/));
  assert.throws(() => include(open([{ name: 'form.ink', disk: 1 }]), 'form.ink'),
    archiveError(true, /Split archive members/));
});

test('bounds byte size, declared expansion, member names and directory count', () => {
  assert.throws(() => createArchiveLibrary(new Uint8Array(archiveLimits.bytes + 1), { id: 'size.zip' }),
    archiveError(true, /exceeds 16000000 bytes/));
  assert.throws(() => include(open([], { count: archiveLimits.entries + 1 }), 'miss'),
    archiveError(true, /exceeds 10000 entries/));
  assert.throws(() => include(open([{ name: 'x'.repeat(archiveLimits.nameCharacters + 1) }]), 'miss'),
    archiveError(true, /name exceeds 8000 characters/));
  assert.throws(() => include(open([{ name: 'big', size: archiveLimits.entryBytes + 1 }]), 'big'),
    archiveError(true, /exceeds 4000000 expanded bytes/));
  const large = Array.from({ length: 17 }, (_, index) => ({ name: `stub-${index}`, size: archiveLimits.entryBytes }));
  assert.throws(() => include(open(large), 'stub-0'), archiveError(true, /exceeds 64000000 declared expanded bytes/));
  assert.throws(() => createArchiveLibrary(new Uint8Array(), { id: '' }), /Archive IDs require/);
  assert.throws(() => createArchiveLibrary('record', { id: 'name' }), /Archive data must be bytes/);
});
