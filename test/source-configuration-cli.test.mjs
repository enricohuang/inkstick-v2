import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata, rendererNames } from '../dist/index.js';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const view = body => `@startuml\n${body}\n@enduml`;
const run = async (cwd, args, source) => {
  const child = spawn(process.execPath, [cli, ...args], { cwd });
  const done = once(child, 'close');
  const output = [], errors = [];
  child.stdout.on('data', chunk => output.push(chunk));
  child.stderr.on('data', chunk => errors.push(chunk));
  child.stdin.end(source);
  const [code] = await done;
  return { code, stdout: Buffer.concat(output).toString(), stderr: Buffer.concat(errors).toString() };
};
const workspace = async t => {
  const root = await mkdtemp(join(tmpdir(), 'inkstick-config-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
};
const record = (root, name, text) => writeFile(join(root, name), text);
const success = result => assert.equal(result.code, 0, result.stderr);

test('applies repeated long and classic flags in their authored order', async t => {
  const root = await workspace(t);
  await record(root, 'first.cfg', '!$title = "Prepared"');
  await record(root, 'second.cfg', '!$title = $title + " for delivery"');
  const result = await run(root, ['compile', '-', '--config', 'first.cfg', '-config', 'second.cfg'], view('A -> B : $title'));
  success(result);
  assert.equal(JSON.parse(result.stdout).events[0].label, 'Prepared for delivery');
});

test('selects named configured diagrams in an unclosed original file', async t => {
  const root = await workspace(t);
  await record(root, 'root.ink', '@startuml\nclass Hidden');
  await record(root, 'setup.cfg', '@startuml(id=SUMMARY) summary\nclass Dispatch\n@enduml\n' +
    '@startuml(id=HANDOFF) handoff\nA -> B : Ready\n@enduml');
  const result = await run(root, ['compile', 'root.ink', '--config', 'setup.cfg']);
  success(result);
  const documents = JSON.parse(result.stdout).documents;
  assert.deepEqual(documents.map(row => row.sourceId), ['SUMMARY', 'HANDOFF']);
  assert.deepEqual(documents[0].diagram.nodes.map(row => row.id), ['Dispatch']);
  assert.equal(documents[1].diagram.events[0].label, 'Ready');
});

test('renders an individually selected named document in both renderer styles', async t => {
  const root = await workspace(t);
  const original = view('class Hidden');
  await record(root, 'setup.cfg', '@startuml(id=ONE) class-one\nclass First\n@enduml\n' +
    '@startuml(id=TWO) diagram-two\nA -> B : Ready\n@enduml');
  for (const renderer of rendererNames) {
    const result = await run(root, ['render', '-', '--config', 'setup.cfg', '--document', 'TWO', '--metadata', '--renderer', renderer], original);
    success(result);
    const metadata = extractDiagramMetadata(result.stdout);
    assert.equal(metadata.source, original);
    assert.equal(metadata.document.sourceId, 'TWO');
    assert.equal(metadata.model.events[0].label, 'Ready');
  }
});

test('preprocess emits the applied defaults and physical source logs', async t => {
  const root = await workspace(t);
  await record(root, 'preset.cfg', '!$title = "Configured"\n!log selected $title');
  const result = await run(root, ['preprocess', '-', '--config', 'preset.cfg', '--json'], view('A -> B : $title'));
  success(result);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.source, view('A -> B : Configured'));
  assert.deepEqual(receipt.logs.map(log => log.text), ['selected Configured']);
  assert.equal(receipt.logs[0].location.file, join(root, 'preset.cfg'));
});

test('loads the CLI configuration from its working directory and imports from the diagram', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'diagrams'));
  await mkdir(join(root, 'settings'));
  await record(root, 'diagrams/delivery.ink', 'class Root');
  await record(root, 'diagrams/parts.ink', 'class Part');
  await record(root, 'settings/parts.ink', 'class Wrong');
  await record(root, 'settings/preset.cfg', '!include parts.ink');
  const result = await run(root, ['compile', 'diagrams/delivery.ink', '--config', 'settings/preset.cfg']);
  success(result);
  assert.deepEqual(JSON.parse(result.stdout).nodes.map(node => node.id), ['Part', 'Root']);
});

test('reports a missing explicit configuration filename', async t => {
  const root = await workspace(t);
  const result = await run(root, ['compile', '-', '--config', 'missing.cfg'], 'class Main');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /missing\.cfg/);
  assert.match(result.stderr, /ENOENT/);
});

test('requires text input for configuration options before opening the file', async t => {
  const root = await workspace(t);
  await record(root, 'model.json', JSON.stringify({ type: 'class', nodes: [{ id: 'Main', kind: 'class' }] }));
  for (const action of ['compile', 'validate', 'preprocess', 'render']) {
    const result = await run(root, [action, 'model.json', '--config', 'not-read.cfg']);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /--config requires text input/);
  }
});

test('requires valid UTF-8 local configuration bytes', async t => {
  const root = await workspace(t);
  await record(root, 'malformed.cfg', new Uint8Array([0xc3, 0x28]));
  const result = await run(root, ['compile', '-', '--config', 'malformed.cfg'], 'class Main');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /must contain valid UTF-8 source/);
  assert.match(result.stderr, /malformed\.cfg/);
});

test('bounds configuration bytes and decoded characters', async t => {
  const root = await workspace(t);
  await record(root, 'big.cfg', 'a'.repeat(800001));
  await record(root, 'wide.cfg', 'a'.repeat(200001));
  const bytes = await run(root, ['compile', '-', '--config', 'big.cfg'], 'class Main');
  assert.equal(bytes.code, 1);
  assert.match(bytes.stderr, /800000/);
  const characters = await run(root, ['compile', '-', '--config', 'wide.cfg'], 'class Main');
  assert.equal(characters.code, 1);
  assert.match(characters.stderr, /character budget/);
});

test('reports validation against the physical configuration and emits prefix logs first', async t => {
  const root = await workspace(t);
  await record(root, 'check.cfg', '!log checking\n!assert 0 : "blocked"');
  const result = await run(root, ['validate', '-', '--config', 'check.cfg', '--json'], 'class Main');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /check\.cfg:1: checking/);
  const report = JSON.parse(result.stdout);
  assert.equal(report.diagnostics[0].sourceLine, '!assert 0 : "blocked"');
  assert.deepEqual(report.diagnostics[0].location, { file: join(root, 'check.cfg'), line: 2, column: 1 });
});

test('describes the available configuration option and rejects it on unrelated commands', async t => {
  const root = await workspace(t);
  const help = await run(root, ['--help']);
  success(help);
  assert.match(help.stdout, /--config PATH/);
  const validation = await run(root, ['versions', '--config', 'unused.cfg']);
  assert.equal(validation.code, 1);
  assert.match(validation.stderr, /--config applies to preprocess, compile, validate and render/);
});

test('invalidates a locally cached SVG when a configuration changes the model', async t => {
  const root = await workspace(t);
  await record(root, 'root.ink', 'class $label');
  await record(root, 'default.cfg', '!$label="First"');
  const args = ['render', 'root.ink', '--config', 'default.cfg', '--skip-fresh', '-o', 'view.svg'];
  success(await run(root, args));
  const before = await readFile(join(root, 'view.svg'), 'utf8');
  const hit = await run(root, args);
  success(hit);
  assert.match(hit.stderr, /Skipped fresh output/);
  await record(root, 'default.cfg', '!$label="Second"');
  success(await run(root, args));
  const after = await readFile(join(root, 'view.svg'), 'utf8');
  assert.notEqual(after, before);
  assert.equal(extractDiagramMetadata(after).model.nodes[0].id, 'Second');
});

test('keeps memory receipts behind the verbose flag while preserving ordinary configured logs', async t => {
  const root = await workspace(t);
  await record(root, 'observe.cfg', '!$state="Ready"\n!log visible\n!dump_memory checkpoint');
  const args = ['compile', '-', '--config', 'observe.cfg'];
  const quiet = await run(root, args, 'class Main');
  const verbose = await run(root, [...args, '--verbose'], 'class Main');
  success(quiet);
  success(verbose);
  assert.match(quiet.stderr, /visible/);
  assert.doesNotMatch(quiet.stderr, /memory dump/);
  assert.match(verbose.stderr, /memory dump checkpoint\nglobal \$state = Ready/);
  assert.equal(quiet.stdout, verbose.stdout);
});

test('writes both configured output names once per requested document', async t => {
  const root = await workspace(t);
  await record(root, 'setup.cfg', '@startuml first-deck\nclass First\n@enduml\n@startuml second-deck\nclass Second\n@enduml');
  const result = await run(root, ['render', '-', '--config', 'setup.cfg', '--output-dir', 'exports'], view('class Unused'));
  success(result);
  assert.deepEqual((await readdir(join(root, 'exports'))).sort(), ['first-deck.svg', 'second-deck.svg']);
});

test('prepends sorted preincludes before configs while replaying overlapping spellings', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'settings'));
  await mkdir(join(root, 'settings/deep'));
  await record(root, 'settings/10.cfg', '!$stage ?= ""\n!$stage = $stage + "A"');
  await record(root, 'settings/20.cfg', '!$stage = $stage + "B"');
  await record(root, 'settings/deep/30.cfg', '!$stage = $stage + "C"');
  await record(root, 'final.cfg', '!$stage = $stage + "D"');
  const result = await run(root, ['compile', '-', '--config', 'final.cfg',
    '-Isettings/*.cfg', '--include', 'settings/*.cfg', '-I', 'settings/10.cfg',
    '--include=settings/deep/**/*.cfg'], view('A -> B : $stage'));
  success(result);
  assert.equal(JSON.parse(result.stdout).events[0].label, 'ABACD');
});

test('keeps question marks literal in include operands and permits an empty star selection', async t => {
  if (process.platform === 'win32') return t.skip('Question marks are reserved in Windows filenames.');
  const root = await workspace(t);
  await record(root, 'section?.cfg', '!$stage = "loading"');
  await record(root, 'sectionX.cfg', '!$stage = "unexpected"');
  const result = await run(root, ['compile', '-', '-I', 'section?.cfg', '--include', 'absent-*.cfg'], 'A -> B : $stage');
  success(result);
  assert.equal(JSON.parse(result.stdout).events[0].label, 'loading');
});

test('preincluded fragments retain their physical file origins and resolve imports from the diagram', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'settings'));
  await mkdir(join(root, 'views'));
  await record(root, 'settings/setup.cfg', '!include parts.ink\n!log Parts loaded');
  await record(root, 'views/layout.ink', 'class Layout');
  await record(root, 'views/parts.ink', 'class Correct');
  await record(root, 'settings/parts.ink', 'class Incorrect');
  const result = await run(root, ['preprocess', 'views/layout.ink', '-I', 'settings/setup.cfg', '--json']);
  success(result);
  const receipt = JSON.parse(result.stdout);
  assert.match(receipt.source, /class Correct[\s\S]*class Layout/);
  assert.doesNotMatch(receipt.source, /Incorrect/);
  assert.deepEqual(receipt.logs.map(log => [log.text, log.location.file, log.location.line]),
    [['Parts loaded', join(root, 'settings', 'setup.cfg'), 2]]);
});

test('reports invalid preinclude filenames and rejects the flag for canonical input before lookup', async t => {
  const root = await workspace(t);
  await record(root, 'canonical.json', JSON.stringify({ type: 'class', nodes: [{ id: 'Layout', kind: 'class' }] }));
  await mkdir(join(root, 'settings'));
  const unavailable = await run(root, ['compile', '-', '-I', 'missing.cfg'], 'class Main');
  assert.equal(unavailable.code, 1);
  assert.match(unavailable.stderr, /ENOENT.*missing\.cfg/s);
  const directory = await run(root, ['compile', '-', '--include', 'settings'], 'class Main');
  assert.equal(directory.code, 1);
  assert.match(directory.stderr, /--include needs a source file/);
  for (const command of ['compile', 'validate', 'preprocess', 'render', 'obfuscate']) {
    const result = await run(root, [command, 'canonical.json', '--include', 'not-read.cfg']);
    assert.equal(result.code, 1, command);
    assert.match(result.stderr, /--include requires text input/, command);
    assert.doesNotMatch(result.stderr, /ENOENT/, command);
  }
});
