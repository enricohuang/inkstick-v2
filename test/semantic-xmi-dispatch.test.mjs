import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  eclipseUml2XmiProfile, nativeXmiProfile, prepareEclipseUml2XmiExportArtifacts,
  prepareNativeXmiExportArtifacts, prepareSemanticXmiExportArtifacts,
  prepareSemanticXmiImportArtifacts, semanticXmiProfiles, SemanticDataError,
} from '@inkstick/core';

const fixture = fileURLToPath(new URL('../examples/semantic/eclipse-uml2-library.model.json', import.meta.url));
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const load = file => JSON.parse(readFileSync(file, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const scratch = context => {
  const directory = mkdtempSync(join(tmpdir(), 'inkstick-eclipse-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test('shared XMI preparation selects the exact native or Eclipse adapter', () => {
  const model = load(fixture);
  assert(semanticXmiProfiles.includes(eclipseUml2XmiProfile));
  const native = prepareSemanticXmiExportArtifacts(model, { profile: nativeXmiProfile });
  assert.deepEqual(native, prepareNativeXmiExportArtifacts(model, { profile: nativeXmiProfile }));
  assert.deepEqual(prepareSemanticXmiImportArtifacts(native.bundle).imported.model, model);
  const eclipse = prepareSemanticXmiExportArtifacts(model, { profile: eclipseUml2XmiProfile });
  assert.deepEqual(eclipse, prepareEclipseUml2XmiExportArtifacts(model));
  assert.deepEqual(prepareSemanticXmiImportArtifacts(eclipse.bundle).imported.model, model);
});

test('shared XMI preparation rejects the wrong declared format with source context', () => {
  const bundle = prepareNativeXmiExportArtifacts(load(fixture), { profile: nativeXmiProfile }).bundle;
  assert.throws(() => prepareSemanticXmiImportArtifacts({ ...bundle, profile: eclipseUml2XmiProfile }, {
    sourceName: 'library.bundle.json',
  }), (error) => {
    assert(error instanceof SemanticDataError);
    assert.equal(error.diagnostics[0].code, 'semantic-xmi-format-profile-mismatch');
    assert.equal(error.diagnostics[0].path, '/format');
    assert.equal(error.diagnostics[0].source.name, 'library.bundle.json');
    return true;
  });
});

test('CLI publishes the Eclipse adapter report and restores its model', context => {
  const directory = scratch(context);
  const exported = join(directory, 'exported');
  const restored = join(directory, 'restored');
  const one = run('semantic-xmi-export', fixture, '--profile', eclipseUml2XmiProfile, '--output-dir', exported);
  assert.equal(one.status, 0, one.stderr);
  assert.equal(load(join(exported, 'adapter-report.json')).targetUmlVersion, '2.5');
  assert.deepEqual(JSON.parse(one.stdout).manifest, load(join(exported, 'manifest.json')));
  const two = run('semantic-xmi-import', join(exported, 'bundle.json'), '--output-dir', restored);
  assert.equal(two.status, 0, two.stderr);
  assert.equal(load(join(restored, 'adapter-report.json')).targetUmlVersion, '2.5.1');
  assert.deepEqual(load(join(restored, 'model.json')), load(fixture));
});

test('an unrelated Profile option refuses Eclipse CLI publication', context => {
  const output = join(scratch(context), 'refused');
  const result = run('semantic-xmi-export', fixture, '--profile', eclipseUml2XmiProfile, '--complete-profiles', '--output-dir', output, '--json');
  assert.equal(result.status, 1);
  const [diagnostic] = JSON.parse(result.stderr).diagnostics;
  assert.equal(diagnostic.code, 'eclipse-cell-option-scope');
  assert.equal(diagnostic.path, '/options/completeApplications');
  assert.equal(existsSync(output), false);
});
