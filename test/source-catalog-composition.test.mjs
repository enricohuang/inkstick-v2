import assert from 'node:assert/strict';
import test from 'node:test';
import { CatalogError, catalogLimits, combineSourceCatalogs, createMemorySourceCatalog, parseText } from '@inkstick/core';

const request = (target, from) => ({ target, from, location: { line: 1, column: 1 } });
const make = (version, modules, themes = {}) => createMemorySourceCatalog({
  standardLibraries: { dispatch: { version, modules } }, themes,
});

test('first supplied resource and metadata win while other modules stay reachable', () => {
  const regional = make('1.3', { 'review/root.puml': '!include receipt.iuml', 'review/duplicate.puml': 'class Regional' }, { Ferry: '' });
  const common = make('1.0', { 'review/receipt.iuml': 'class Receipt', 'review/duplicate.puml': 'class Common' }, { Yard: '', Ferry: '' });
  const merged = combineSourceCatalogs(regional, common);
  assert.deepEqual(merged.themeNames, ['Ferry', 'Yard']);
  assert.equal(merged.standardLibraries.dispatch.version, '1.3');
  assert.equal(merged.include(request('<dispatch/review/duplicate>')).source, 'class Regional');
  assert.deepEqual(Object.keys(merged.standardLibraryModules.dispatch), ['review/root.puml', 'review/duplicate.puml', 'review/receipt.iuml']);
  assert.equal(merged.standardLibraryModules.dispatch['review/duplicate.puml'].source, 'class Regional');
  const model = parseText('!include <dispatch/review/root>\nclass Host\nHost --> Receipt', { include: merged.include });
  assert.ok(model.nodes.some(node => node.id === 'Receipt'));
});

test('callback-only providers can participate in lookup while snapshots require complete members', () => {
  const callback = {
    themeNames: [], standardLibraries: { dispatch: { name: 'dispatch', version: '2', source: '' } },
    include: ({target}) => target === '<dispatch/live>' ? { id: 'live.iuml', source: 'class Live' } : undefined,
  };
  const local = make('1', { 'local.puml': 'class Local' });
  const merged = combineSourceCatalogs(callback, local);
  assert.equal(merged.standardLibraries.dispatch.version, '2');
  assert.equal(merged.standardLibraryModules.dispatch, undefined);
  assert.equal(merged.include(request('<dispatch/live>')).id, 'live.iuml');
  assert.equal(merged.include(request('<dispatch/local>')).source, 'class Local');
});

test('provider boundaries reject malformed discovery metadata and continue to expose an empty catalog', () => {
  const empty = combineSourceCatalogs();
  assert.deepEqual(empty.themeNames, []);
  assert.equal(empty.include(request('missing.ink')), undefined);
  assert.throws(() => combineSourceCatalogs(...Array.from({length: catalogLimits.providers + 1}, () => empty)),
    error => error instanceof CatalogError && error.unsupported && /64 providers/.test(error.message));
  assert.throws(() => combineSourceCatalogs({ ...empty, standardLibraries: { Dispatch: { name: 'Dispatch', version: '', source: '' } } }),
    /Library metadata requires lowercase names/);
  assert.throws(() => combineSourceCatalogs({ ...empty, themeNames: ['bad/name'] }), /slash separators/);
});
