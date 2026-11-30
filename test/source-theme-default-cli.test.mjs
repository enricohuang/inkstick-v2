import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const path = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const themeRoot = fileURLToPath(new URL('../examples/source-catalog-installation/palette/', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [path, ...args], { input, encoding: 'utf8', maxBuffer: 4_000_000 });
function success(args, input) {
  const result = run(args, input);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('a CLI preset enters each source envelope independently before authored styles', () => {
  const source = '@startuml first\nclass Fleet\n@enduml\n@startuml second\ntitle Second sheet\nclass Ramp\n@enduml';
  const result = JSON.parse(success(['compile', '-', '--source-theme', 'loading', '--theme-path', themeRoot], source));
  assert.deepEqual(result.documents.map(entry => entry.diagram.title), ['Installed loading queue', 'Second sheet']);
  for (const { diagram } of result.documents)
    assert.equal(diagram.styleRules.find(rule => rule.selector.target === 'page').style.background, '#f0f8fc');
});

test('the command-line theme and compact base appearance act independently', () => {
  const source = 'Loader -> Dispatcher: $success("Gate open")';
  const result = JSON.parse(success(['compile', '-', '--source-theme', 'bluegray', '--theme', 'chalk'], source));
  assert.equal(result.theme, 'chalk');
  assert.match(result.events[0].label, /<color:#B5BD00>Gate open<\/color>/);
});

test('invalid defaults retain their configuration source and refuse nontext inputs', () => {
  const result = run(['compile', '-', '--source-theme', 'nowhere', '--json'], 'class Depot');
  assert.equal(result.status, 1);
  const location = JSON.parse(result.stderr).diagnostics[0].location;
  assert.equal(location.file, '<command-line-theme>');
  assert.equal(location.line, 1);
  assert.match(run(['compile', '-', '--source-theme', 'x\ny'], 'class Depot').stderr, /one bounded theme name/);
  const empty = run(['compile', '-', '--source-theme=', '--json'], 'class Depot');
  assert.equal(JSON.parse(empty.stderr).diagnostics[0].code, 'cli');
  const canonical = '{"version":1,"type":"class","nodes":[],"edges":[]}';
  assert.match(run(['compile', '-', '--source-theme', 'bluegray'], canonical).stderr, /requires text source/);
});
