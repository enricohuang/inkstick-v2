import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { extractDiagramMetadata, fontFace } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const cli = fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const ttf = fileURLToPath(new URL('../assets/fonts/Kalam-Regular.ttf',import.meta.url));
const otf = fileURLToPath(new URL('./fixtures/fonts/sample-catalog.otf',import.meta.url));
const source = 'class "<font:Catalogue>Ri</font>" as Book';
const run = (args,input,cwd) => spawnSync(process.execPath,[cli,...args],{
  input,cwd,encoding:'utf8',maxBuffer:12_000_000,
});
const ok = (result) => {
  assert.equal(result.status,0,result.stderr);
  return result;
};
const refuse = (result,pattern) => {
  assert.notEqual(result.status,0);
  assert.match(result.stderr,pattern);
};
const capture = (file,name='Catalogue') => ['--font',name+'='+file];
const compile = (flags,body=source) => ok(run(['compile','-',...flags],body));
const file = async (callback) => {
  const dir = await mkdtemp(join(tmpdir(),'inkstick-cli-font-check-'));
  try { return await callback(dir); }
  finally { await rm(dir,{recursive:true,force:true}); }
};

test('advertises repeatable local TTF and OTF arguments in CLI help', () => {
  assert.match(ok(run(['--help'])).stdout,/repeatable --font NAME=PATH/);
});

test('compiles source with exact original bytes and portable filename provenance', async () => {
  const result = JSON.parse(compile(capture(ttf)).stdout);
  const resource = result.fonts.Catalogue;
  assert.deepEqual(Buffer.from(resource.faces[0].data,'base64'),await readFile(ttf));
  assert.equal(resource.source,basename(ttf));
  assert.equal(result.fontAliases,undefined);
});

test('validates the captured source without a fallback warning', () => {
  const result = ok(run(['validate','-','--json',...capture(otf)],source));
  const verdict = JSON.parse(result.stdout);
  assert.equal(verdict.ok,true);
  assert.deepEqual(verdict.diagnostics,[]);
});

test('renders the authoritative alias and recovers the CLI supplied face', async () => file(async dir => {
  const output = join(dir,'catalogued.svg');
  const args = ['render','-','--renderer','excalidraw','--metadata',...capture(otf),'-o',output];
  ok(run(args,source));
  const bytes = await readFile(otf);
  const svg = await readFile(output,'utf8');
  assert.ok(svg.includes('font-family="'+fontExportName(fontFace(bytes))+'"'));
  assert.deepEqual(Buffer.from(extractDiagramMetadata(svg).model.fonts.Catalogue.faces[0].data,'base64'),bytes);
}));

test('works with a source path as well as the text standard input form', async () => file(async dir => {
  const input = join(dir,'catalogued.ink');
  await writeFile(input,source);
  const payload = JSON.parse(ok(run(['compile',input,...capture(otf)])).stdout);
  assert.equal(payload.fonts.Catalogue.faces[0].italic,true);
}));

test('retains the normal source fallback when the font argument is absent', () => {
  const result = compile([]);
  assert.deepEqual(JSON.parse(result.stdout).fontAliases,{Catalogue:'diagram'});
  assert.match(result.stderr,/because no snapshot was supplied/);
});

test('groups repeatable faces under the same authored family', () => {
  const result = JSON.parse(compile([...capture(ttf),...capture(otf)]).stdout);
  assert.deepEqual(result.fonts.Catalogue.faces.map(({weight,italic})=>[weight,italic]),[[400,false],[650,true]]);
});

test('keeps independent family entries for different local font registrations', () => {
  const body = 'class "<font:Catalogue>Ri</font> <font:Notes>Reference</font>" as Book';
  const result = JSON.parse(compile([...capture(otf),...capture(ttf,'Notes')],body).stdout);
  assert.deepEqual(Object.keys(result.fonts),['Catalogue','Notes']);
});

test('reads a filename containing an equals sign and spaces', async () => file(async dir => {
  const path = join(dir,'one = catalogue.otf');
  await copyFile(otf,path);
  const result = JSON.parse(compile(capture(path)).stdout);
  assert.equal(result.fonts.Catalogue.source,'one = catalogue.otf');
}));

test('rejects malformed pairs and an empty local path', () => {
  for (const value of ['Catalogue','Catalogue=','=folder']) {
    refuse(run(['compile','-','--font',value],source),/--font requires NAME=PATH/);
  }
});

test('reports a missing local file instead of falling back implicitly', async () => file(async dir => {
  refuse(run(['compile','-',...capture(join(dir,'Missing.ttf'))],source),/ENOENT.*Missing\.ttf/);
}));

test('rejects an unsupported font file and an oversized local snapshot', async () => file(async dir => {
  const other = join(dir,'unavailable.woff');
  await writeFile(other,'wOFF--------');
  refuse(run(['compile','-',...capture(other)],source),/Convert collections or WOFF/);
  const huge = join(dir,'oversized.ttf');
  await writeFile(huge,'');
  await truncate(huge,16_000_001);
  refuse(run(['compile','-',...capture(huge)],source),/16000000/);
}));

test('rejects repeated weight and italic descriptors in one family', () => {
  refuse(run(['compile','-',...capture(ttf),...capture(ttf)],source),/Each weight\/italic combination needs one face/);
});

test('rejects font flags on canonical JSON before opening a supplied file', () => {
  const model = JSON.stringify({type:'class',nodes:[{id:'Book',kind:'class'}]});
  refuse(run(['compile','-',...capture('missing-file.ttf')],model),/--font requires text input/);
});

test('works with explicitly supplied source configurations and relative filenames', async () => file(async dir => {
  const config = join(dir,'typography.cfg');
  const font = join(dir,'typeface.otf');
  await writeFile(config,'!$name="Catalogue"');
  await copyFile(otf,font);
  const compiled = ok(run(['compile','-','--config','typography.cfg',...capture('typeface.otf')],
    'class "<font:$name>Ri</font>" as Book',dir));
  assert.equal(JSON.parse(compiled.stdout).fonts.Catalogue.source,'typeface.otf');
  assert.doesNotMatch(compiled.stderr,/because no snapshot was supplied/);
}));

test('includes captured font identity in the existing CLI freshness check', async () => file(async dir => {
  const target = join(dir,'catalogue.svg');
  const render = (path) => ok(run(['render','-','--skip-fresh','-o',target,...capture(path)],source));
  render(ttf);
  const original = await readFile(target,'utf8');
  assert.match(render(ttf).stderr,/Skipped fresh output/);
  assert.doesNotMatch(render(otf).stderr,/Skipped fresh output/);
  const changed = await readFile(target,'utf8');
  assert.notEqual(changed,original);
  assert.equal(extractDiagramMetadata(changed).model.fonts.Catalogue.source,basename(otf));
}));
