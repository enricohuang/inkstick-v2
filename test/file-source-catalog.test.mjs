import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { CatalogError, catalogLimits, compileText, createFileSourceCatalog, createSourceDecoder } from '@inkstick/core';

async function workspace(t) {
  const base = await mkdtemp(join(tmpdir(), 'inkstick-catalog-test-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const put = async (path, data) => {
    const file = join(base, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
    return realpath(file);
  };
  return { base, put };
}

test('the first installed library root owns its namespace and captures physical source', async t => {
  const { base, put } = await workspace(t);
  await put('regions/Dispatch/review/root.puml', '!include receipt');
  const owned = await put('regions/Dispatch/review/receipt.iuml', 'class "Regional receipt" as Receipt');
  await put('common/dispatch/review/receipt.iuml', 'class "Common receipt" as Receipt');
  await put('common/dispatch/other.puml', 'class Other');
  await put('common/Extra/notice.ink', 'class Skipped');
  const catalog = createFileSourceCatalog({ baseDirectory: base, standardLibraryPaths: ['regions', 'common'],
    metadata: { dispatch: { version: '1.3', source: 'Regional catalog' } } });
  await put('regions/Dispatch/review/receipt.iuml', 'class Changed');
  const compiled = compileText('!include <dispatch/review/root>\nclass Host\nHost --> Receipt', { include: catalog.include });
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.nodes[0].label, 'Regional receipt');
  assert.equal(compiled.sourceMap['nodes.0'].file, owned);
  assert.deepEqual(Object.keys(catalog.standardLibraries), ['dispatch', 'extra']);
  assert.equal(catalog.standardLibraries.dispatch.version, '1.3');
  assert.deepEqual(Object.keys(catalog.standardLibraryModules.extra), []);
  assert.equal(catalog.standardLibraryModules.dispatch['other.puml'], undefined);
});

test('local theme auxiliary files retain their original real paths and selected charset', async t => {
  const { base, put } = await workspace(t);
  await put('themes/puml-theme-review.puml', '!include shared/caption.iuml');
  const source = await put('themes/shared/caption.iuml', Buffer.from('title Colis reçu', 'latin1'));
  assert.throws(() => createFileSourceCatalog({ baseDirectory: base, themePaths: ['themes'] }),
    error => error instanceof CatalogError && /valid UTF-8/.test(error.message));
  const catalog = createFileSourceCatalog({ baseDirectory: base, themePaths: ['themes'], decode: createSourceDecoder('ISO-8859-1') });
  assert.deepEqual(catalog.themeNames, ['review']);
  const compiled = compileText('!include theme:///review/puml-theme-review.puml\nclass Host', { include: catalog.include });
  assert.equal(compiled.input.title, 'Colis reçu');
  assert.equal(compiled.sourceMap.title.file, source);
});

test('file source installation enforces search-root and scan-depth budgets', async t => {
  const { base, put } = await workspace(t);
  assert.throws(() => createFileSourceCatalog({ themePaths: Array.from({ length: catalogLimits.providers }, () => base) }),
    error => error instanceof CatalogError && error.unsupported && /63 search roots/.test(error.message));
  const nested = Array.from({ length: catalogLimits.depth + 1 }, () => 'm').join('/');
  await put(`catalog/Dispatch/${nested}/receipt.puml`, 'class Receipt');
  assert.throws(() => createFileSourceCatalog({ baseDirectory: base, standardLibraryPaths: ['catalog'] }),
    error => error instanceof CatalogError && error.unsupported && /40 directory levels/.test(error.message));
});
