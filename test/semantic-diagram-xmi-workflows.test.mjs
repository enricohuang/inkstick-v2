import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  exportUmlDiagramXmi, nativeXmiProfile, parseUmlDiagramJson, prepareSemanticXmiExportArtifacts,
  prepareSemanticXmiImportArtifacts, SemanticDataError, semanticXmiProfiles, umlDiagramXmiProfile,
} from '@inkstick/core';
import { auditedDiagram } from '../examples/semantic/diagram-audit-xmi.mjs';
import { libraryInterchange } from '../examples/semantic/diagram-library-xmi.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const options = { profile: umlDiagramXmiProfile };
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const run = (input, ...args) => spawnSync(process.execPath, [cli, ...args], {
  encoding: 'utf8', input, maxBuffer: 8 * 1024 * 1024,
});
const workspace = context => {
  const root = mkdtempSync(join(tmpdir(), 'inkstick-diagram-xmi-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};
const sha = value => createHash('sha256').update(value).digest('hex');

test('shared SDK artifacts add schemas only by request and retain exact file bytes', () => {
  assert(semanticXmiProfiles.includes(umlDiagramXmiProfile));
  const doc = libraryInterchange();
  const plain = prepareSemanticXmiExportArtifacts(doc, options);
  const enriched = prepareSemanticXmiExportArtifacts(doc, { ...options, includeSchemas: true });
  assert.deepEqual(enriched.bundle, exportUmlDiagramXmi(doc, options));
  assert.deepEqual(enriched.bundle, plain.bundle);
  assert.equal(plain.files.filter(file => file.fileName.endsWith('.xsd')).length, 0);
  assert.equal(enriched.files.filter(file => file.fileName.endsWith('.xsd')).length, 8);
  for (const row of enriched.manifest.files) {
    const file = enriched.files.find(({ fileName }) => fileName === row.fileName);
    assert.equal(row.sha256, sha(file.content));
    assert.equal(row.bytes, Buffer.byteLength(file.content));
  }
  assert(enriched.files.some(file => file.fileName === 'schema-set.json'));
  assert(enriched.files.some(file => file.fileName === 'xmi-name-configuration.xmi'));
});

test('shared import keeps schema output separate from the parsed diagram and origins', () => {
  const wire = exportUmlDiagramXmi(libraryInterchange(), options);
  const choice = { profile: wire.profile, resources: wire.resources };
  const bare = prepareSemanticXmiImportArtifacts(choice);
  const withSchemas = prepareSemanticXmiImportArtifacts(choice, { includeSchemas: true });
  assert.deepEqual(withSchemas.imported, bare.imported);
  assert(withSchemas.imported.origins.some(({ elementId, source }) => elementId === 'BookShape' && source.line > 1));
  assert(withSchemas.files.some(file => file.fileName === 'diagram.json'));
});

test('native model profiles and diagram identity options stay explicitly scoped', () => {
  assert.throws(() => prepareSemanticXmiExportArtifacts(libraryInterchange(), { profile: nativeXmiProfile }),
    error => error instanceof SemanticDataError && error.diagnostics[0].code === 'semantic-xmi-format-profile-mismatch');
  assert.throws(() => prepareSemanticXmiExportArtifacts(libraryInterchange().model, {
    profile: nativeXmiProfile, includeSchemas: true,
  }), error => error instanceof SemanticDataError && error.diagnostics[0].code === 'native-xmi-schemas-unavailable');
  const bundle = exportUmlDiagramXmi(libraryInterchange(), options);
  assert.throws(() => prepareSemanticXmiImportArtifacts(bundle, { identities: { version: 1 } }),
    error => error instanceof SemanticDataError && error.diagnostics[0].code === 'native-xmi-identity-option-scope');
});

test('CLI publishes export and import directories with manifest-verified schema files', context => {
  const root = workspace(context);
  const destination = join(root, 'export');
  const imported = join(root, 'import');
  const doc = libraryInterchange();
  const exported = run(JSON.stringify(doc), 'semantic-xmi-export', '-', '--profile', options.profile,
    '--xmi-schemas', '--output-dir', destination);
  assert.equal(exported.status, 0, exported.stderr);
  assert.equal(readdirSync(destination).filter(name => name.endsWith('.xsd')).length, 8);
  const cliManifest = JSON.parse(exported.stdout).manifest;
  assert.deepEqual(cliManifest, readJson(join(destination, 'manifest.json')));
  for (const file of cliManifest.files) assert.equal(file.sha256, sha(readFileSync(join(destination, file.fileName))));
  const reopened = run(undefined, 'semantic-xmi-import', join(destination, 'bundle.json'),
    '--xmi-schemas', '--output-dir', imported);
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.deepEqual(readJson(join(imported, 'diagram.json')), parseUmlDiagramJson(doc));
});

test('CLI explicitly transports Profile application roles through primary diagram XML', () => {
  const exported = run(JSON.stringify(auditedDiagram()), 'semantic-xmi-export', '-', '--profile', options.profile,
    '--diagram-profiles');
  assert.equal(exported.status, 0, exported.stderr);
  const { profile, resources } = JSON.parse(exported.stdout);
  const imported = run(JSON.stringify({ profile, resources }), 'semantic-xmi-import', '-',
    '--diagram-profiles', '--expanded-profiles');
  assert.equal(imported.status, 0, imported.stderr);
  const instances = JSON.parse(imported.stdout).document.model.profileData.instances;
  assert.deepEqual(instances.map(instance => [instance.base.ref, instance.baseProperties.length]), [
    ['Dispatch', 1], ['Customer', 1],
  ]);
});

test('CLI option or work failures publish no partial artifact directory', context => {
  const root = workspace(context);
  const json = JSON.stringify(libraryInterchange());
  const args = ['semantic-xmi-export', '-', '--profile', options.profile];
  const missing = run(json, ...args, '--xmi-schemas');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--xmi-schemas requires --output-dir/);
  const existing = join(root, 'existing');
  writeFileSync(existing, 'stale');
  const collision = run(json, ...args, '--output-dir', existing);
  assert.equal(collision.status, 1);
  assert.equal(readFileSync(existing, 'utf8'), 'stale');
  const destination = join(root, 'limited');
  const limited = run(json, ...args, '--output-dir', destination, '--max-xmi-steps', '1', '--json');
  assert.equal(limited.status, 2, limited.stderr);
  assert.equal(JSON.parse(limited.stderr).status, 'inconclusive');
  assert.equal(existsSync(destination), false);
});
