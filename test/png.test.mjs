import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { renderPng, renderSvg, svgToPng } from '@inkstick/core';

const examples = new URL('../examples/', import.meta.url);
const model = JSON.parse(await readFile(new URL('class.json', examples), 'utf8'));
const text = await readFile(new URL('sequence.ink', examples), 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const dimensions = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

test('PNG and SVG share the measured scene at default and double scale', async () => {
  const png = await renderPng(model);
  const svg = await renderSvg(model);
  assert.deepEqual(png.subarray(0, 8), Buffer.from('89504e470d0a1a0a', 'hex'));
  assert.deepEqual(dimensions(png), [288, 436]);
  assert.deepEqual(png, svgToPng(svg));
  assert.deepEqual(dimensions(svgToPng(svg, { scale: 2 })), [576, 872]);
});

test('invalid scale and oversize viewport are refused before rasterization', async () => {
  const svg = await renderSvg(model);
  assert.throws(() => svgToPng(svg, { scale: Infinity }), /PNG scale/);
  assert.throws(() => svgToPng(svg, { scale: 0 }), /PNG scale/);
  const large = '<svg xmlns="http://www.w3.org/2000/svg" width="9000" height="9000"/>';
  assert.throws(() => svgToPng(large), /64 million pixels/);
});

test('CLI PNG bytes match the SDK for a Sequence from stdin', async () => {
  const result = spawnSync(process.execPath, [cli, 'render', '-', '--format', 'png', '--scale', '1.5'], { input: text });
  assert.equal(result.status, 0, result.stderr.toString());
  assert.deepEqual(result.stdout, await renderPng(text, { scale: 1.5 }));
  assert.deepEqual(dimensions(result.stdout), [678, 594]);
});
