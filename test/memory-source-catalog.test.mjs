import assert from 'node:assert/strict';
import test from 'node:test';
import { CatalogError, catalogLimits, compileText, createMemorySourceCatalog } from '@inkstick/core';

const position = { line: 1, column: 1 };
const lookup = (catalog, target, from) => catalog.include({ target, from, location: position });

test('the compiler resolves a portable library entry and its own relative module', () => {
  const catalog = createMemorySourceCatalog({ standardLibraries: {
    Dispatch: {
      version: '1.2', source: 'Dispatch team examples',
      modules: {
        'reviews/root.puml': '!include ./label.iuml',
        'reviews/label.iuml': { id: 'catalog/receipt.iuml', source: 'class Parcel' },
        'label.puml': 'class Outside',
      },
    },
  } });
  assert.deepEqual(catalog.standardLibraries.dispatch, { name: 'dispatch', version: '1.2', source: 'Dispatch team examples' });
  const input = '!include <DISPATCH/reviews/root>\nclass Report\nReport --> Parcel';
  const result = compileText(input, { include: catalog.include });
  assert.equal(result.ok, true);
  assert.equal(result.input.nodes[0].id, 'Parcel');
  assert.equal(result.sourceMap['nodes.0'].file, 'catalog/receipt.iuml');
  const direct = compileText('!include <dispatch/reviews/label.iuml>\nclass Report\nReport --> Parcel', { include: catalog.include });
  assert.equal(direct.ok, true);
  assert.equal(direct.sourceMap['nodes.0'].file, 'catalog/receipt.iuml');
  const root = lookup(catalog, 'stdlib:///Dispatch/reviews/root.puml');
  assert.equal(root.source, '!include ./label.iuml');
  assert.equal(lookup(catalog, './label', root.id).source, 'class Outside');
});

test('themes retain exact names and separate private and shared module preferences', () => {
  const catalog = createMemorySourceCatalog({
    themes: {
      Dock: { source: '!include page', modules: { 'page.iuml': 'title Dock' } },
      Yard: '!include page',
    },
    themeModules: { 'page.iuml': 'title Shared' },
  });
  assert.deepEqual(catalog.themeNames, ['Dock', 'Yard']);
  const dock = lookup(catalog, 'theme:///Dock/puml-theme-Dock.puml');
  const yard = lookup(catalog, 'theme:///Yard/puml-theme-Yard.puml');
  assert.equal(lookup(catalog, 'page', dock.id).source, 'title Dock');
  assert.equal(lookup(catalog, 'page', yard.id).source, 'title Shared');
  assert.equal(lookup(catalog, 'theme:///dock/puml-theme-dock.puml'), undefined);
  assert.equal(lookup(catalog, '../../page', dock.id), undefined);
  assert.equal(lookup(catalog, 'https://example.org/other.puml', yard.id), undefined);
  assert.equal(compileText('!include theme:///Dock/puml-theme-Dock.puml\nclass Gate', {include:catalog.include}).input.title, 'Dock');
});

test('catalogs capture text once and expose immutable standard-library snapshots', () => {
  const records = { kits: { modules: { 'entry.puml': 'class Original' } } };
  const catalog = createMemorySourceCatalog({ standardLibraries: records });
  records.kits.modules['entry.puml'] = 'class Later';
  lookup(catalog, '<kits/entry>').source = 'class Changed';
  const source = { id: 'stdlib:///kits/entry.puml', source: 'class Original' };
  assert.deepEqual(lookup(catalog, '<kits/entry>'), source);
  assert.deepEqual(catalog.standardLibraryModules.kits['entry.puml'], source);
  assert.ok(Object.isFrozen(catalog.standardLibraryModules.kits['entry.puml']));
});

test('scoped path, ID and work budget errors are actionable', () => {
  const library = modules => ({ standardLibraries: { dispatch: { modules } } });
  const invalid = [
    [library({ '../secret.iuml': '' }), /stay inside/, false],
    [library({ 'a/../same.puml': '', 'same.puml': '' }), /Duplicate normalized/, false],
    [library({ a: { id: 'same', source: 'A' }, b: { id: 'same', source: 'B' } }), /Conflicting catalog source identity/, false],
    [library({ tooLarge: 'x'.repeat(catalogLimits.moduleCharacters + 1) }), /200000/, true],
    [{ themes: { __shared__: '' } }, /reserved/, false],
  ];
  for (const [input, message, unsupported] of invalid)
    assert.throws(() => createMemorySourceCatalog(input), error => error instanceof CatalogError &&
      message.test(error.message) && error.unsupported === unsupported && error.hint.length > 0);
  const catalog = createMemorySourceCatalog();
  assert.throws(() => lookup(catalog, '<broken'), /Unclosed standard-library reference/);
  assert.throws(() => lookup(catalog, 'theme:///x/%random'), /malformed URI escapes/);
  assert.equal(lookup(catalog, '<empty/module>'), undefined);
});
