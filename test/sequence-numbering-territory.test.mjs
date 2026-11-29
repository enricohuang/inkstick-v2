import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { compileDocumentSet, compileDocumentSetAsync, compileText, compileTextAsync, render, rendererNames, validate } from '@inkstick/core';

const fixtureUrl = new URL('../examples/sequence-numbering-territory.ink', import.meta.url);
const example = await readFile(fixtureUrl,'utf8');
const firstMessage = 'Desk -> Review : Scan the receipt';
const source = 'autonumber 1720 "¤¤ #,##0.00"\n' + firstMessage;
const labels = rendering => rendering.layout.rows.filter(row => row.event.type==='message').map(row => row.numberLabel);
const runtime = locale => ({ runtime: { locale } });

for (const [locale, expected] of [
  ['de-DE','EUR 1.720,00'],
  ['ja-JP','JPY 1,720.00'],
  ['ar-EG','EGP ١٬٧٢٠٫٠٠'],
  ['en-GB','GBP 1,720.00'],
  ['fr-CA','CAD 1\u00a0720,00'],
  ['bg-BG','EUR 1\u00a0720,00'],
  ['en','XXX 1,720.00'],
  ['es-419','XXX 1,720.00'],
  ['de-DE-u-cu-gbp','GBP 1.720,00'],
  ['ar-EG-u-nu-latn','EGP 1,720.00'],
  ['zh-CN-u-nu-hanidec','CNY 1,720.00'],
]) {
  test(`a compact Sequence with locale ${locale} displays ${expected}`, async () => {
    const result = compileText(source,runtime(locale));
    assert.equal(result.ok,true);
    assert.deepEqual(result.input.numberingFormat,{locale});
    assert.deepEqual(labels(await render(result.input)),[expected]);
  });
}

for (const text of [firstMessage,'autonumber off\n'+firstMessage]) {
  test(`keeps an unnumbered source independent of locale for ${JSON.stringify(text)}`, () => {
    assert.equal(compileText(text,runtime('de-DE')).input.numberingFormat,undefined);
  });
}

test('a locale applies when numbering starts in an authored fragment', async () => {
  const text = 'alt Deliver\n'+source+'\nend';
  const result = compileText(text,runtime('de-DE'));
  assert.deepEqual(result.input.numberingFormat,{locale:'de-DE'});
  assert.deepEqual(labels(await render(result.input)),['EUR 1.720,00']);
});

test('compiled locales agree after sync and async source expansion', async () => {
  const text='!procedure $number()\n  autonumber 1720 "¤¤ #,##0.00"\n!endprocedure\n$number()\n'+firstMessage;
  const options=runtime('de-DE');
  const sync=compileText(text,options);
  const async=await compileTextAsync(text,options);
  assert.deepEqual(sync.input,async.input);
  assert.deepEqual(labels(await render(async.input)),['EUR 1.720,00']);
});

test('an invalid text runtime locale fails with a located source diagnostic', () => {
  const result=validate(source,runtime('de_DE'));
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(row=>[row.code,row.location?.line]),[['text-syntax',1]]);
});

test('packet compilation preserves the runtime locale for the numbered Sequence only', async () => {
  const other='@startuml\n'+firstMessage+'\n@enduml\n';
  const packet=example+'\n'+other;
  const options=runtime('de-DE');
  const sync=compileDocumentSet(packet,options);
  const async=await compileDocumentSetAsync(packet,options);
  assert.equal(sync.ok,true);
  assert.deepEqual(sync.input,async.input);
  assert.deepEqual(sync.input.documents.map(({diagram})=>diagram.numberingFormat),[{locale:'de-DE'},undefined]);
});

test('the CLI locale flag delivers the same canonical formatting option', async () => {
  const run=promisify(execFile);
  const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
  const {stdout}=await run(process.execPath,[cli,'compile',fileURLToPath(fixtureUrl),'--locale','de-DE']);
  assert.deepEqual(JSON.parse(stdout).numberingFormat,{locale:'de-DE'});
  assert.deepEqual(labels(await render(JSON.parse(stdout))),['€ 1.720,00','EUR 1.721,00']);
});

test('the generated territory mappings and license match their CLDR receipt', async () => {
  const root=new URL('../',import.meta.url);
  const file=new URL('third_party/cldr/provenance.json',root);
  const provenance=JSON.parse(await readFile(file,'utf8'));
  const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
  const table=await readFile(new URL(provenance.output,root));
  const license=await readFile(new URL('third_party/cldr/LICENSE.txt',root));
  assert.equal(provenance.regions,255);
  assert.equal(provenance.asOf,'2026-10-15');
  assert.equal(hash(table),provenance.outputSha256);
  assert.equal(hash(license),provenance.licenseSha256);
});

for (const renderer of rendererNames) {
  test(`${renderer} derives the German currency for the runnable source`, async () => {
    const input=compileText(example,runtime('de-DE')).input;
    assert.deepEqual(labels(await render(input,{renderer})),['€ 1.720,00','EUR 1.721,00']);
  });
}
