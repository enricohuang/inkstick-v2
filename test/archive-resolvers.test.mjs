import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  ArchiveError, archiveLimits, createFileIncludeResolver, createFileLibraryResolver, createMemoryLibraryResolver,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const request = (target, from) => ({ target, from, location: { line: 1, column: 1 } });
const zip = source => zipRecords([{ name: 'entry.ink', source }]).bytes;
const member = library => library?.include(request('entry.ink'))?.source;
const archiveError = (unsupported, message) => error =>
  error instanceof ArchiveError && error.unsupported === unsupported && message.test(error.message);

async function temporary(run) {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-library-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('portable memory libraries prefer a relative sibling and allow root fallback', () => {
  const resolver = createMemoryLibraryResolver({
    'workflow/team.zip': zip('class Team'),
    'team.zip': zip('class Global'),
    'shared.zip': zip('class Shared'),
  });
  assert.equal(member(resolver(request('./team.zip', 'workflow/diagram.ink'))), 'class Team');
  assert.equal(member(resolver(request('./shared.zip', 'workflow/diagram.ink'))), 'class Shared');
  assert.equal(member(resolver(request('team.zip', 'archive:///shared.zip/entry.ink'))), 'class Global');
  assert.equal(resolver(request('missing.zip')), undefined);
});

test('discovers normalized URL library identities without making web requests', () => {
  const resolver = createMemoryLibraryResolver({
    'https://EXAMPLE.org:443/revisions/library.jar#selection': zip('class Revision'),
  });
  const relative = resolver(request('./library.jar', 'https://example.org/revisions/root.ink?stage=production'));
  assert.equal(relative.id, 'https://example.org/revisions/library.jar');
  assert.equal(member(relative), 'class Revision');
  assert.equal(resolver(request('https://example.org/revisions/./library.jar#other')), relative);
});

test('validates bundle names and rejects normalized duplicates', () => {
  assert.throws(() => createMemoryLibraryResolver({ 'd/../same.zip': zip(''), 'same.zip': zip('') }),
    archiveError(false, /Duplicate normalized archive name same.zip/));
  assert.throws(() => createMemoryLibraryResolver({ 'https://EXAMPLE.org:443/kit.zip': zip(''),
    'https://example.org/kit.zip#part': zip('') }), archiveError(false, /Duplicate normalized archive name/));
  assert.throws(() => createMemoryLibraryResolver({ '': zip('') }), /Archive names require/);
  assert.throws(() => createMemoryLibraryResolver({ ['a'.repeat(8001)]: zip('') }), /Archive names require/);
});

test('snapshots contents and keeps unused malformed archives lazy', () => {
  const bytes = zip('class Stable');
  const bundle = { 'old.zip': bytes, 'broken.zip': Buffer.from('broken') };
  const resolver = createMemoryLibraryResolver(bundle);
  const stored = resolver(request('old.zip'));
  bytes.fill(0);
  bundle['old.zip'] = zip('class Changed');
  assert.equal(resolver(request('old.zip')), stored);
  assert.equal(member(stored), 'class Stable');
  const broken = resolver(request('broken.zip'));
  assert.equal(broken.id, 'broken.zip');
  assert.throws(() => member(broken), archiveError(false, /no complete ZIP end record/));
});

test('enforces count and byte limits for supplied archive bundles', () => {
  const many = Object.fromEntries(Array.from({ length: 65 }, (_, index) => [`archive-${index}.zip`, Buffer.alloc(0)]));
  assert.throws(() => createMemoryLibraryResolver(many), archiveError(true, /64 libraries/));
  const bytes = new Uint8Array(archiveLimits.bytes);
  assert.throws(() => createMemoryLibraryResolver({ a: bytes, b: bytes, c: bytes, d: bytes, e: bytes }),
    archiveError(true, /64000000 bytes/));
});

test('chooses physical origin, then the configured directories in order', () => temporary(async directory => {
  const sibling = join(directory, 'diagrams');
  const first = join(directory, 'first');
  const second = join(directory, 'second');
  await Promise.all([mkdir(sibling), mkdir(first), mkdir(second)]);
  await Promise.all([
    writeFile(join(sibling, 'same.zip'), zip('class Sibling')),
    writeFile(join(first, 'same.zip'), zip('class First')),
    writeFile(join(second, 'same.zip'), zip('class Second')),
    writeFile(join(second, 'only.zip'), zip('class Only')),
  ]);
  const resolver = createFileLibraryResolver({ baseDirectory: directory, paths: ['first', 'second'] });
  assert.equal(member(resolver(request('same.zip', join(sibling, 'caller.ink')))), 'class Sibling');
  assert.equal(member(resolver(request('same.zip'))), 'class First');
  assert.equal(member(resolver(request('only.zip'))), 'class Only');
  assert.equal(member(resolver(request(join(second, 'same.zip')))), 'class Second');
}));

test('uses a single realpath snapshot across symbolic aliases and file updates', () => temporary(async directory => {
  const file = join(directory, 'stable.zip');
  await writeFile(file, zip('class Stable'));
  await symlink('stable.zip', join(directory, 'alias.zip'));
  const resolver = createFileLibraryResolver({ baseDirectory: directory });
  const original = resolver(request('stable.zip'));
  const alias = resolver(request('alias.zip'));
  assert.equal(original.id, await realpath(file));
  assert.equal(alias, original);
  await writeFile(file, zip('class Updated'));
  assert.equal(member(resolver(request('alias.zip'))), 'class Stable');
  assert.equal(member(createFileLibraryResolver({ baseDirectory: directory })(request('alias.zip'))), 'class Updated');
}));

test('skips remote and archive origins and missing non-directory paths', () => temporary(async directory => {
  await writeFile(join(directory, 'found.zip'), zip('class Found'));
  const resolver = createFileLibraryResolver({ baseDirectory: directory });
  for (const item of [
    request('found.zip', 'https://example.org/root.ink'),
    request('found.zip', 'archive:///source.zip/caller.ink'),
    request('https://example.org/found.zip'),
    request('found.zip/descendant.zip'),
    request('missing.zip'),
  ]) assert.equal(resolver(item), undefined);
}));

test('reports nonfiles and over-limit files without caching unusable snapshots', () => temporary(async directory => {
  await mkdir(join(directory, 'folder.zip'));
  const file = join(directory, 'large.zip');
  await writeFile(file, Buffer.alloc(0));
  await truncate(file, archiveLimits.bytes + 1);
  const resolver = createFileLibraryResolver({ baseDirectory: directory });
  assert.throws(() => resolver(request('folder.zip')), archiveError(false, /not a regular file/));
  assert.throws(() => resolver(request('large.zip')), archiveError(true, /16000000 bytes/));
  await writeFile(file, zip('class Ready'));
  assert.equal(member(resolver(request('large.zip'))), 'class Ready');
}));

test('accepts a source byte decoder while preserving existing text include lookup', () => temporary(async directory => {
  const libraryFile = join(directory, 'local.zip');
  await writeFile(libraryFile, zip([0xe9]));
  await writeFile(join(directory, 'source.ink'), 'class Existing');
  const seen = [];
  const loadArchive = createFileLibraryResolver({ baseDirectory: directory, decode(bytes, id) {
    seen.push({ bytes: [...bytes], id });
    return 'class Équipe';
  } });
  assert.equal(member(loadArchive(request('local.zip'))), 'class Équipe');
  assert.deepEqual(seen, [{ bytes: [0xe9], id: `archive:///${encodeURIComponent(await realpath(libraryFile))}/entry.ink` }]);
  const loadText = createFileIncludeResolver({ baseDirectory: directory });
  assert.equal(loadText(request('source.ink')).source, 'class Existing');
  assert.equal(loadText(request('<builtin>')), undefined);
}));
