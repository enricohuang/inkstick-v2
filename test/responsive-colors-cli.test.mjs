import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata, parseText, render, svgToPng } from '@inkstick/core';

const executable = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const source = await readFile(new URL('../examples/source-media-colors.ink', import.meta.url), 'utf8');
const responsive = '--responsive-colors';
function execute(args, input) {
  return spawnSync(process.execPath, [executable, ...args], { input, maxBuffer: 16_000_000 });
}
function run(args, input) {
  const result = execute(args, input);
  assert.equal(result.status, 0, result.stderr.toString());
  return result;
}

test('responsive color compilation preserves model export settings and validates nested fields', () => {
  const prior = parseText(source);
  prior.exportOptions = { dpi: 144, svg: { title: 'Cargo < 1t', dimensionStyle: false, responsiveColorScheme: false } };
  const model = JSON.parse(run(['compile', '-', responsive, '--dark-mode'], JSON.stringify(prior)).stdout);
  assert.equal(model.colorScheme, 'dark');
  assert.deepEqual(model.exportOptions, { dpi: 144, svg: { title: 'Cargo < 1t', dimensionStyle: false, responsiveColorScheme: true } });
  const invalid = execute(['validate', '-', responsive, '--json'], JSON.stringify({ ...prior, exportOptions: { svg: 'invalid' } }));
  assert.equal(invalid.status, 1);
  assert.match(invalid.stdout.toString(), /schema/);
});

test('responsive color compilation applies to every named source diagram', () => {
  const packet = '@startuml depot\nclass Depot\n@enduml\n@startuml cargo\nclass Cargo\n@enduml\n';
  const { documents } = JSON.parse(run(['compile', '-', '--document-set', responsive], packet).stdout);
  assert.deepEqual(documents.map(entry => entry.diagram.exportOptions.svg.responsiveColorScheme), [true, true]);
});

test('SVG and PNG agree on the fallback and preserve editable source and cache identity', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'inkstick-responsive-cli.'));
  try {
    const path = join(temporary, 'cargo.svg');
    const flag = ['render', '-', responsive, '--skip-fresh', '-o', path];
    run(flag, source);
    const svg = await readFile(path);
    assert.match(svg.toString(), /data-inkstick-color-fallback="light"/);
    assert.equal(extractDiagramMetadata(svg).source, source);
    assert.match(run(flag, source).stderr.toString(), /Skipped fresh output/);
    run([...flag, '--dark-mode'], source);
    const dark = await readFile(path);
    assert.notDeepEqual(dark, svg);
    const metadata = extractDiagramMetadata(dark);
    assert.equal(metadata.source, source);
    assert.equal(metadata.model.colorScheme, 'dark');
    assert.equal(metadata.model.exportOptions.svg.responsiveColorScheme, true);
    const bare = run(['render', '-', responsive, '--dark-mode', '--format', 'png', '--no-metadata'], source).stdout;
    const expected = await render(metadata.model);
    assert.deepEqual(bare, svgToPng(expected.svg));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
