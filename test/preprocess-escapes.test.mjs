import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileText, createMemoryIncludeResolver, parseText, preprocessText, preprocessingCapabilities, render,
} from '@inkstick/core';

const example = await readFile(new URL('../examples/preprocess-escaped-lines.ink', import.meta.url), 'utf8');
const run = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
};

test('escaped sigils preserve literal names and calls alongside genuine substitutions', () => {
  const source = '!$name = "Resolved"\nA -> B: %dollar()name %percent()upper(hold) $name %upper(hold)';
  const model = parseText(source);
  assert.equal(model.events[0].label, '$name %upper(hold) Resolved HOLD');
  assert.equal(run('!$suffix="Zone"\n$suffix##Name $suffix##%dollar()tag').source, 'ZoneName Zone$tag');
  assert.equal(run('!$literal=%dollar()+"name"\n!$name="Value"\n$literal').source, '$name');
});

test('physical breaks produce separate statements and retain both original source spans', () => {
  const source = 'A -> B: Start%breakline()B --> A: Finish';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.events.map(event => event.label), ['Start', 'Finish']);
  assert.deepEqual(compiled.sourceMap['events.1'], { line: 1, column: source.indexOf('B --> A') + 1 });
  assert.equal(run('one%breakline()%breakline() two').source, 'one\n\n two');
});

test('physical row breaks support structural member boundaries and log text', () => {
  const source = 'class Review {%breakline() +control : Text%breakline()}';
  assert.deepEqual(parseText(source).nodes[0].attributes, [{ name: 'control', visibility: 'public', type: 'Text' }]);
  const output = run('!log East%breakline()West\nA -> B: Confirm');
  assert.equal(output.logs[0].text, 'East\nWest');
  assert.equal(output.source, 'A -> B: Confirm');
});

test('errors on generated suffix rows point to the physical module and source columns', () => {
  const module = 'A -> B: Start%breakline()9bad';
  const root = '  !include module.ink';
  const include = createMemoryIncludeResolver({ 'module.ink': module });
  const result = compileText(root, { include, sourceName: 'root.ink' });
  const [failure] = result.diagnostics;
  assert.equal(failure.sourceLine, module);
  assert.equal(failure.location.file, 'module.ink');
  assert.equal(failure.location.line, 1);
  assert.equal(failure.location.column, module.indexOf('9bad') + 1);
  assert.equal(failure.expansionTrace[0].file, 'root.ink');
  assert.equal(failure.expansionTrace[0].column, 3);
});

test('generated percent and dollar run once and invalid call arity is located', () => {
  const escaped = '%percent()breakline() %dollar()a';
  assert.equal(run(escaped).source, '%breakline() $a');
  for (const name of ['%breakline', '%dollar', '%percent']) {
    assert.ok(preprocessingCapabilities.builtins.includes(name));
    const result = preprocessText('A -> B: ' + name + '(1)');
    assert.equal(result.diagnostics[0].message, 'Invalid argument count for ' + name + '.');
    assert.equal(result.diagnostics[0].location.column, 9);
  }
});

test('the runnable template handoff matches the rendered canonical captions', async () => {
  const model = parseText(example);
  assert.deepEqual(model.events.map(event => event.label), [
    'Template owner $owner', 'Resolved owner Dispatch', 'Keep %upper(Pending) as literal text',
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(example, { renderer })).svg, (await render(model, { renderer })).svg);
  }
});

test('the CLI expands the runnable source and compiles both messages from one input row', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const options = { input: example, encoding: 'utf8' };
  const expanded = execFileSync(process.execPath, [cli, 'preprocess', '-'], options);
  assert.match(expanded, /Template owner \$owner\nReviewer --> Clerk: Resolved owner Dispatch/);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [cli, 'compile', '-'], options)), parseText(example));
});
