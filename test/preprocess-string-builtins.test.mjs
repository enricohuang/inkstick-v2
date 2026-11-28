import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createMemoryIncludeResolver, parseText, preprocessText, preprocessingCapabilities, render,
} from '@inkstick/core';

const sample = await readFile(new URL('../examples/preprocess-string-labels.ink', import.meta.url), 'utf8');
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('string conversion preserves ordered JSON spelling and supports ordinary text concatenation', () => {
  const source = [
    '!$data = {"id":1e+03,"id":0.20}',
    '!$label = %string($data.id) + 2',
    '%string($data) $label',
  ].join('\n');
  assert.equal(expand(source), '{"id":1e+03,"id":0.20} 0.202');
  assert.equal(expand('%string(%str2json(\'{"ratio":1.20e2}\'))'), '{"ratio":1.20e2}');
});

test('string length, search, and case conversion use UTF-16 and language-independent mappings', () => {
  const values = '%strlen("A🧭B") %strpos("A🧭B","B") %strpos("A","") %strpos("A","B") %upper("groß i") %lower("ΟΣ I")';
  assert.equal(expand(values, { runtime: { locale: 'tr-TR' } }), '4 3 0 -1 GROSS I ος i');
});

test('substring offsets can select a UTF-16 unit and positive lengths clamp to the end', () => {
  assert.equal(expand('%substr("A🧭B",1,2) %substr("A🧭B",3,100) %substr("A🧭B",1)'), '🧭 B 🧭B');
  assert.equal(expand('%substr("A🧭B",1,1)'), '🧭'[0]);
  assert.equal(expand('[%substr("north",5,-1)] [%substr("north",10)]'), '[] []');
});

test('substring treats noninteger positions as zero until the author converts them', () => {
  const variables = { $input: { start: 2, length: 3 } };
  const source = [
    '[%substr("north","2")] [%substr("north",$input.start,$input.length)]',
    '%substr("north",%intval($input.start),%intval($input.length))',
  ].join('\n');
  assert.equal(expand(source, { variables }), '[north] []\nrth');
});

test('substring bounds, arity and output limits retain the physical source token', () => {
  const module = 'A -> B: 🧭 %substr("north",3,-1)';
  const failure = preprocessText('!include captions.ink', {
    sourceName: 'packet.ink', include: createMemoryIncludeResolver({ 'captions.ink': module }),
  }).diagnostics[0];
  assert.deepEqual(failure.location, { file: 'captions.ink', line: 1, column: module.indexOf('%substr') + 1 });
  assert.equal(failure.expansionTrace[0].file, 'packet.ink');
  assert.match(failure.hint, /nonnegative/);
  assert.match(preprocessText('%upper()').diagnostics[0].message, /argument count/);
  assert.equal(preprocessText('%upper("ßß")', { limits: { outputCharacters: 3 } }).diagnostics[0].code, 'text-unsupported');
});

test('the locker example renders the expanded diagram and advertises its builtins', async () => {
  const model = parseText(sample);
  assert.equal(model.title, 'Locker handoff in EAST');
  assert.deepEqual(model.events.map(event => event.label), ['Open locker-72', 'Confirm code length 9']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(sample, { renderer })).svg, (await render(model, { renderer })).svg);
  }
  for (const name of ['%string', '%strlen', '%upper', '%lower', '%strpos', '%substr'])
    assert.ok(preprocessingCapabilities.builtins.includes(name));
});

test('the CLI expands the same strings passed through its plain text frontend', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const options = { input: sample, encoding: 'utf8' };
  const text = execFileSync(process.execPath, [cli, 'preprocess', '-'], options);
  assert.match(text, /Receiver --> Dispatcher: Confirm code length 9/);
  const compiled = execFileSync(process.execPath, [cli, 'compile', '-'], options);
  assert.deepEqual(JSON.parse(compiled), parseText(sample));
});
