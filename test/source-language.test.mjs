import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { compileText, sourceKeywords, sourceLanguage, textDiagramTypes } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (...args) => promisify(execFile)(process.execPath, [cli, ...args]);

test('SDK discovery keeps a sorted immutable vocabulary and valid documentation link', () => {
  assert.equal(sourceKeywords.length, 163);
  assert.deepEqual(sourceKeywords, [...new Set(sourceKeywords)].sort());
  assert.ok(Object.isFrozen(sourceKeywords));
  assert.equal(textDiagramTypes.length, 11);
  assert.equal(sourceLanguage.keywords, sourceKeywords);
  assert.ok(sourceLanguage.cssProperties.includes('MaximumWidth'));
  assert.ok(sourceLanguage.ignoredHistoricalCssProperties.includes('WordWrap'));
  assert.equal(sourceLanguage.skinParameters.length, 478);
  assert.deepEqual(sourceLanguage.skinParameters, [...new Set(sourceLanguage.skinParameters)].sort());
  assert.ok(sourceLanguage.skinParameters.includes('classfontcolor'));
  assert.ok(Object.isFrozen(sourceLanguage.skinParameters));
  const docs = readFileSync(new URL(`../${sourceLanguage.reference}`, import.meta.url), 'utf8');
  assert.match(docs, /PlantUML MIT 1\.2026\.8/);
  assert.equal(compileText('skinparam BackgroundColor transparent\nclass Parcel').input.type, 'class');
});

test('CLI plain and JSON vocabulary correspond to the SDK', async () => {
  const [keywordRows, keywordJson, properties, propertyJson] = await Promise.all([
    run('keywords'), run('--list-keywords', '--json'), run('-language'), run('--language', '--json'),
  ]);
  assert.deepEqual(keywordRows.stdout.trimEnd().split('\n'), sourceKeywords);
  assert.deepEqual(JSON.parse(keywordJson.stdout), { dialect: sourceLanguage.dialect, keywords: sourceKeywords });
  assert.match(properties.stdout, /^CSS properties\nFontName\n/);
  assert.match(properties.stdout, /\nRecognized skin parameters\nactivitybackgroundcolor\n/);
  assert.deepEqual(JSON.parse(propertyJson.stdout), sourceLanguage);
  await assert.rejects(run('language', 'anything.ink'), error => /language takes no input files/.test(error.stderr));
});
