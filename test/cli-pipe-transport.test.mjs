import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const render = (source, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input: source, maxBuffer: 16 * 1024 * 1024,
});
const packet = [
  '@startuml first', 'class Parcel', '@enduml',
  '@startuml next', 'class Receipt', '@enduml',
].join('\n') + '\n';
const delimiter = '::next-sheet::';

test('stdin framing separates complete artifacts and keeps raw transport metadata', () => {
  const source = '@@@format SVG\r\n' + packet.replaceAll('\n', '\r\n');
  const result = render(source, '--format', 'png', '--metadata', '--pipe-delimiter', delimiter);
  assert.equal(result.status, 0, result.stderr.toString());
  const frames = result.stdout.toString().split(delimiter);
  assert.equal(frames.length, 2);
  for (const [index, frame] of frames.entries()) {
    const expected = index === 0 ? 'Parcel' : 'Receipt';
    assert.match(frame, /^<\?xml|^<svg/);
    assert.match(frame, /<\/svg>\s*$/);
    const metadata = extractDiagramMetadata(frame);
    assert.equal(metadata.source, source);
    assert.doesNotMatch(metadata.expandedSource, /@@@format/);
    assert.equal(metadata.model.nodes[0].id, expected);
  }
});

test('the last valid pipe format overrides the selected artifact format', () => {
  const source = '@@@format atxt\n@@@format png\n@startuml\nclass Parcel\n@enduml\n';
  const result = render(source, '--format', 'svg', '--metadata');
  assert.equal(result.status, 0, result.stderr.toString());
  assert.deepEqual([...result.stdout.subarray(0,8)], [137,80,78,71,13,10,26,10]);
  assert.equal(extractDiagramMetadata(result.stdout).source, source);
});

test('bad format directives retain physical line and column and emit no artifact', () => {
  const result = render('  @@@format pdf\n' + packet, '--json', '--pipe-delimiter', delimiter);
  assert.equal(result.status, 1);
  assert.equal(result.stdout.length, 0);
  const [diagnostic] = JSON.parse(result.stderr.toString()).diagnostics;
  assert.equal(diagnostic.code, 'text-unsupported');
  assert.deepEqual(diagnostic.location, { line: 1, column: 3 });
});

test('quiet pipe errors still fail and a multiplexed artifact needs framing', () => {
  const quiet = render('@@@format svg\nclass {', '-pipeNoStderr', '--json');
  assert.equal(quiet.status, 1);
  assert.equal(quiet.stdout.length + quiet.stderr.length, 0);
  const unframed = render(packet);
  assert.equal(unframed.status, 1);
  assert.equal(unframed.stdout.length, 0);
  assert.match(unframed.stderr.toString(), /Multiple document outputs/);
  const framed = render('@@@format atxt\n' + packet, '-pipedelimitor', delimiter);
  assert.equal(framed.status, 0, framed.stderr.toString());
  const [first, second, extra] = framed.stdout.toString().split(delimiter);
  assert.match(first, /Parcel/);
  assert.match(second, /Receipt/);
  assert.equal(extra, undefined);
});
