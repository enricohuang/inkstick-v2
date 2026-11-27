import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { editNativeProfiles, NativeProfileApplicationIndex, SemanticDataError } from '@inkstick/core';
import { auditEditRequest } from '../examples/semantic/audit-profile-edits.mjs';
import { auditIdentity } from '../examples/semantic/expanded-audit-profile.mjs';
import { auditInstance, auditedIdentity, taggedAuditModel } from '../examples/semantic/audit-tag-values.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, 'semantic-profile-edit', ...args], { input, encoding: 'utf8', maxBuffer: 1024 * 1024 });
const hasCode = code => issue => issue instanceof SemanticDataError && issue.diagnostics.some(diagnostic => diagnostic.code === code);

test('versioned edit requests commit scoped role choices and preserve the input', () => {
  const request = auditEditRequest();
  const original = JSON.stringify(request);
  const result = editNativeProfiles(request);
  assert.deepEqual(result, editNativeProfiles(original));
  assert.equal(result.operations, 2);
  assert.deepEqual(result.model.profileData.instances.map(instance => instance.baseProperties[0].ref), ['MachineBase', '@profile/Audit/Logged/base']);
  const tags = new NativeProfileApplicationIndex(result.model).tags;
  assert.deepEqual(tags.values(auditInstance, auditIdentity('eventCount'))[0].effective, [{ integer: '12' }]);
  assert.equal(JSON.stringify(request), original);
});

test('empty requests preserve an absent carrier and an explicit completeness option', () => {
  const model = { format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [] };
  const result = editNativeProfiles({ format: 'inkstick.profile-edit', version: 1, model, edits: [], completeApplications: true });
  assert.deepEqual(result.model, model);
  assert.equal(result.completeApplications, true);
  assert.equal(result.operations, 0);
});

test('the second failing operation has its request path and rejects the entire batch', () => {
  const request = auditEditRequest();
  request.edits.push({ op: 'remove-stereotype', instance: auditedIdentity('Missing') });
  assert.throws(() => editNativeProfiles(request, { sourceName: 'audit-request.json' }), error =>
    hasCode('stereotype-instance-unresolved')(error) && error.diagnostics[0].path.startsWith('/edits/2') && error.diagnostics[0].source.name === 'audit-request.json');
  assert.equal(request.model.profileData.instances.length, 1);
  assert.deepEqual(request.model.profileData.instances[0].values, []);
});

test('edit count and wrong operations fail before a transaction opens', () => {
  assert.throws(() => editNativeProfiles(auditEditRequest(), { maxEdits: 1 }), hasCode('profile-edit-limit'));
  assert.throws(() => editNativeProfiles({ ...auditEditRequest(), edits: [{ op: 'unknown' }] }), hasCode('profile-edit-shape'));
});

test('the built CLI and SDK produce the same JSON through stdin and files', async () => {
  const request = auditEditRequest();
  const expected = editNativeProfiles(request);
  const result = run(['-', '--json'], JSON.stringify(request));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-profile-edit-'));
  try {
    const source = join(scratch, 'request.json');
    const output = join(scratch, 'result.json');
    await writeFile(source, '\uFEFF' + JSON.stringify(request));
    const result = run([source, '-o', output]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), expected);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('a rejected CLI edit preserves the destination and JSON diagnostic source', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-profile-edit-'));
  try {
    const output = join(scratch, 'preserved.json');
    await writeFile(output, 'preserve');
    const result = run(['-', '--json', '-o', output], '{');
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    const report = JSON.parse(result.stderr);
    assert.equal(report.status, 'rejected');
    assert.equal(report.diagnostics[0].code, 'json-syntax');
    assert.equal(report.diagnostics[0].source.name, '<stdin>');
    assert.equal(await readFile(output, 'utf8'), 'preserve');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('unapplying a profile through the edit workflow removes its actual instances', () => {
  const request = { ...auditEditRequest(), model: taggedAuditModel(), edits: [{ op: 'unapply-profile', application: auditedIdentity('AuditOnWorkflows') }] };
  assert.deepEqual(editNativeProfiles(request).model.profileData, { version: 2, bindings: [], instances: [] });
});
