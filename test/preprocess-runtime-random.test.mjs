import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createMemoryIncludeResolver, parseDocumentSet, parseText, preprocessText, preprocessingCapabilities, render,
} from '@inkstick/core';

const sample = await readFile(new URL('../examples/runtime-sampling.ink', import.meta.url), 'utf8');
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};
const label = number => 'Inspect slot ' + number;

test('integer conversion preserves decimal signs, BMP Unicode digits, and zero', () => {
  assert.equal(expand('%intval("+١２") %intval("-0")'), '12 0');
  assert.equal(expand('%intval("०९") %intval("-2147483648") %intval("2147483647")'), '9 -2147483648 2147483647');
  for (const input of ['""', '"42 "', '"1.0"', '"𝟜"', '"2147483648"', '"−0"']) {
    const { diagnostics } = preprocessText('%intval(' + input + ')');
    assert.equal(diagnostics[0].code, 'text-syntax');
    assert.equal(diagnostics[0].location.column, 1);
    assert.match(diagnostics[0].message, /integer|32-bit/);
  }
  assert.equal(parseText('Source -> Sink: %intval("٦")').events[0].label, '6');
});

test('SDK-supplied nested numbers and source JSON require explicit integer conversion', () => {
  const options = { variables: { $slots: 12, $data: { slots: 12 }, $fraction: 2.5 } };
  assert.equal(expand('%random(1) %random($slots) %random(%intval($data.slots))', options), '0 0 7');
  for (const source of ['%random($data.slots)', '%random($fraction)', '%random(%str2json("12"))', '%random("12")']) {
    const { diagnostics } = preprocessText(source, options);
    assert.match(diagnostics[0].message, /%intval/);
    assert.match(diagnostics[0].hint, /%random\(min,max\)/);
  }
});

test('random intervals are half-open and preserve narrow negative bounds', () => {
  const call = '%random(-31, -24)';
  const outputs = expand(Array.from({ length: 48 }, () => call).join('\n')).split('\n').map(Number);
  assert.ok(outputs.every(value => value >= -31 && value < -24));
  assert.equal(new Set(outputs).size, 7);
  assert.equal(expand('%random(1) %random(-2147483648,-2147483647)'), '0 -2147483648');
  assert.match(preprocessText('%random(0,0)').diagnostics[0].message, /exclusive/);
  assert.match(preprocessText('%random(-2147483648,2147483647)').diagnostics[0].message, /32-bit width/);
});

test('the sampling example uses the same repeatable stream and renders like literal labels', async () => {
  const model = parseText(sample);
  assert.deepEqual(model.events.map(event => event.label), [7, 1, 8, 12].map(label));
  assert.deepEqual(parseText(sample, { runtime: { seed: 91 } }).events.map(event => event.label), [7, 1, 11, 5].map(label));
  assert.deepEqual(parseText(sample, { runtime: { seed: 92 } }).events.map(event => event.label), [10, 8, 10, 10].map(label));
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(sample, { renderer })).svg, (await render(model, { renderer })).svg);
  }
  assert.ok(preprocessingCapabilities.builtins.includes('%random'));
});

test('includes advance their caller stream and independent document sets reset it', () => {
  const runtime = { seed: 91 };
  const row = '%random(1000)';
  const acrossInclude = expand(row + '\n!include draw.ink\n' + row, {
    runtime, include: createMemoryIncludeResolver({ 'draw.ink': row }),
  });
  assert.equal(acrossInclude, expand([row, row, row].join('\n'), { runtime }));
  const doc = '@startuml\nA -> B: ' + row + '\n@enduml';
  const packet = parseDocumentSet(doc + '\n' + doc, { runtime });
  assert.deepEqual(packet.documents[0].diagram.events, packet.documents[1].diagram.events);
});

test('invalid seeds and included bad arguments retain actionable source diagnostics', () => {
  for (const seed of [0, 1.25, 2147483648]) {
    const [failure] = preprocessText('A -> B: Ready', { runtime: { seed } }).diagnostics;
    assert.equal(failure.code, 'text-syntax');
    assert.match(failure.message, /1 to 2147483647/);
  }
  const source = 'A -> B: 🌐 %random("7")';
  const [failure] = preprocessText('!include bad.ink', {
    sourceName: 'origin.ink', include: createMemoryIncludeResolver({ 'bad.ink': source }),
  }).diagnostics;
  assert.deepEqual(failure.location, { line: 1, column: source.indexOf('%random') + 1, file: 'bad.ink' });
  assert.equal(failure.expansionTrace[0].file, 'origin.ink');
  assert.match(failure.hint, /%intval/);
});

test('CLI options select the same seeded stream as the SDK', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const result = execFileSync(process.execPath, [cli, 'compile', '-', '--random-seed', '91'], {
    input: sample, encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(result), parseText(sample, { runtime: { seed: 91 } }));
});
