import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  compileText, defaultUmlVersion, getUmlBackend, parseDocumentSet, parseText,
  supportedUmlVersions, umlProfiles, validate,
} from '@inkstick/core';

const example = fileURLToPath(new URL('../examples/deployment-legacy.ink', import.meta.url));
const source = await readFile(example, 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });

test('legacy compact deployment lowers nested bindings and maps them to their declarations', () => {
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap.umlVersion, { line: 2, column: 5 });
  assert.equal(result.sourceMap['edges.1'].line, 7);
  assert.deepEqual(parseText(source).edges.map(edge => [edge.from, edge.to, edge.implementationBinding.kind]), [
    ['console', 'workstation', 'deployment'], ['ticket', 'console', 'residence'], ['binary', 'console', 'implementation'],
  ]);
});

test('a Class resident in compact Deployment uses the documented mixing directive', () => {
  const omitted = validate(source.replace('allowmixing\n', ''));
  assert.equal(omitted.ok, false);
  assert.match(omitted.diagnostics[0].message, /require allowmixing/);
  assert.deepEqual(omitted.diagnostics[0].location, { line: 4, column: 1 });
  assert.deepEqual(parseText(source.replace('allowmixing', 'allow_mixing')), parseText(source));
});
test('exact edition declarations work before Class, Activity and Sequence syntax', () => {
  for (const [type, edition, body] of [
    ['class', '2.4.1', 'class Card'],
    ['activity', '1.5', 'start\n:Review ticket;\nstop'],
    ['sequence', '1.4', 'Clerk -> Hub: request'],
  ]) {
    const model = parseText(`uml ${edition}\n${body}`);
    assert.equal(model.type, type);
    assert.equal(model.umlVersion, edition);
  }
});

test('a UML declaration inside a literal Class body remains member text', () => {
  const model = parseText('uml 1.4\nclass Ticket {\n  uml 1.5\n}');
  assert.equal(model.umlVersion, '1.4');
  assert.deepEqual(model.nodes[0].attributes, ['uml 1.5']);
  const sequence = parseText('uml -> Clerk: request');
  assert.equal(sequence.events[0].from, 'uml');
});

test('edition failures preserve physical token positions, spelling and actionable diagnostics', () => {
  const unknown = validate('\uFEFF@startuml\r\n  uml 2.7\r\nclass Card\r\n@enduml');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.diagnostics[0].code, 'unsupported-uml-version');
  assert.deepEqual(unknown.diagnostics[0].location, { line: 2, column: 7 });
  assert.equal(unknown.diagnostics[0].sourceLine, '  uml 2.7');
  const malformed = validate('  uml latest\nclass Card');
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(malformed.diagnostics[0].expected, [...supportedUmlVersions]);
  const duplicate = validate('uml 2.4.1\numl 2.5\nclass Card');
  assert.match(duplicate.diagnostics[0].message, /Duplicate umlVersion/);
  assert.deepEqual(duplicate.diagnostics[0].location, { line: 2, column: 5 });
});

test('named documents retain their separately declared UML editions', () => {
  const set = parseDocumentSet('@startuml(id=old)\numl 1.4\nA -> B\n@enduml\n@startuml(id=new)\numl 2.5\nclass Card\n@enduml');
  assert.deepEqual(set.documents.map(entry => [entry.sourceId, entry.diagram.umlVersion]), [
    ['old', '1.4'], ['new', '2.5'],
  ]);
});

test('CLI versions and legacy compile reflect SDK edition selection', () => {
  const report = run(['versions', '--json']);
  assert.equal(report.status, 0, report.stderr);
  assert.deepEqual(JSON.parse(report.stdout), { defaultUmlVersion, supportedUmlVersions, profiles: umlProfiles });
  const built = run(['compile', example]);
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout), parseText(source));
  const failed = run(['validate', '-', '--json'], '  uml 2.7\nclass Card');
  assert.equal(failed.status, 1);
  assert.equal(JSON.parse(failed.stdout).diagnostics[0].code, 'unsupported-uml-version');
});

test('live notation discovery selects edition-specific family and implementation policies', async () => {
  const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  const client = new Client({ name: 'edition-discovery', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [executable], stderr: 'pipe' }));
  try {
    const legacy = await client.callTool({ name: 'inkstick_notations', arguments: { umlVersion: '1.5' } });
    assert.equal(legacy.isError, undefined);
    const result = legacy.structuredContent;
    const edition = getUmlBackend('1.5').profile;
    assert.equal(result.selectedUmlVersion, edition.version);
    assert.deepEqual(result.capabilities, edition.capabilities);
    assert.deepEqual(result.types, edition.diagramTypes);
    assert.deepEqual(result.uml.profiles, umlProfiles);
    assert.equal(result.uml.implementationPolicy.deploymentSource, 'component');
    assert.equal(result.graphNotation['composite-structure'], undefined);
    const unknown = await client.callTool({ name: 'inkstick_notations', arguments: { umlVersion: '2.7' } });
    assert.equal(unknown.isError, true);
  } finally {
    await client.close();
  }
});
