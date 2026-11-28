import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { svgToLatex } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">${body}</svg>`;
const readPng = data => [data.readUInt32BE(16), data.readUInt32BE(20)];
const pathFor = (asset, directory = 'inkstick-assets') => directory + '/' + createHash('sha256').update(asset.data).digest('hex') + '.png';

test('A gradient is an exact PNG asset between native geometry siblings', () => {
  const result = svgToLatex(frame(`
    <defs><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs>
    <path d="M12 118h150" fill="none" stroke="black"/>
    <rect x="24" y="20" width="94" height="78" fill="url(#g)"/>
    <path d="M17 80h60" fill="none" stroke="green"/>
  `), { assetPrefix: 'figures/depot-assets' });
  assert.equal(result.pathCount, 2);
  assert.deepEqual(result.fallbacks, [{ reason: 'gradient or patterned paint',
    bounds: { x: 22, y: 18, width: 98, height: 82 }, asset: result.assets[0].path }]);
  const asset = result.assets[0];
  assert.equal(asset.path, pathFor(asset, 'figures/depot-assets'));
  assert.equal(asset.mimeType, 'image/png');
  assert.equal(asset.data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(readPng(asset.data), [196, 164]);
  const pictures = [...result.tex.matchAll(/\\pgfusepath\{stroke\}|\\includegraphics/g)].map(match => match[0]);
  assert.deepEqual(pictures, ['\\pgfusepath{stroke}', '\\includegraphics', '\\pgfusepath{stroke}']);
});

test('Using the same PNG twice keeps one asset and two independent placements', () => {
  const result = svgToLatex(frame(`
    <rect x="12" y="28" width="40" height="50" fill="#0066ff" opacity=".4"/>
    <rect x="82" y="55" width="40" height="50" fill="#0066ff" opacity=".4"/>
  `));
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].path, pathFor(result.assets[0]));
  assert.equal(result.fallbacks.length, 2);
  assert.notDeepEqual(result.fallbacks[0].bounds, result.fallbacks[1].bounds);
  assert.ok(result.fallbacks.every(fallback => fallback.asset === result.assets[0].path));
  assert.equal([...result.tex.matchAll(/\\includegraphics/g)].length, 2);
});

test('Embedded SVG has a conservative envelope for native image placement', () => {
  const picture = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20"><ellipse cx="14" cy="8" rx="13" ry="7" fill="blue"/></svg>');
  const result = svgToLatex(frame(`
    <image x="20" y="28" width="45" height="30" href="data:image/svg+xml;base64,${picture.toString('base64')}"/>
    <path d="M100 100h70" fill="none" stroke="red"/>
  `), { preamble: false, rasterScale: 1.5 });
  assert.doesNotMatch(result.tex, /\\documentclass/);
  assert.equal(result.pathCount, 1);
  assert.deepEqual(result.fallbacks, [{ reason: 'embedded artwork',
    bounds: { x: 18, y: 26, width: 49, height: 34 }, asset: result.assets[0].path }]);
  assert.deepEqual(readPng(result.assets[0].data), [74, 51]);
});

test('Changing PNG density keeps canvas and vector operands intact', () => {
  const source = frame('<path d="M112 110h50" fill="none" stroke="#222"/><g opacity=".3"><rect x="12" y="20" width="50" height="60" fill="red"/></g>');
  const low = svgToLatex(source, { rasterScale: 1 });
  const high = svgToLatex(source, { rasterScale: 2 });
  assert.deepEqual([low.width, low.height, low.pathCount], [high.width, high.height, high.pathCount]);
  assert.deepEqual(low.fallbacks[0].bounds, high.fallbacks[0].bounds);
  assert.deepEqual(readPng(high.assets[0].data), readPng(low.assets[0].data).map(value => value * 2));
  assert.notEqual(low.assets[0].path, high.assets[0].path);
});

test('Scoped effects use measured conservative islands while preserving painted sibling paths', () => {
  const result = svgToLatex(frame(`
    <defs><filter id="b" x="-.15" y="-.15" width="1.6" height="1.6"><feGaussianBlur stdDeviation="3"/><feOffset dx="10" dy="6"/></filter></defs>
    <rect x="30" y="30" width="70" height="50" stroke="red" stroke-width="4" fill="blue" filter="url(#b)"/>
    <rect x="155" y="110" width="20" height="20" fill="green"/>
  `));
  assert.equal(result.pathCount, 1);
  assert.equal(result.fallbacks[0].reason, 'mask, filter or blend');
  const { x, y, width, height } = result.fallbacks[0].bounds;
  assert.ok(x < 30 && y < 30 && x + width >= 110 && y + height >= 86);
  assert.ok(width < 192 && height < 144);
});

test('Asset paths can contain only bounded relative ASCII directory segments', () => {
  for (const assetPrefix of ['../media', '/media', 'picture/../../other', 'a%2fb', 'C:\\media', 'strange{section}', 'a'.repeat(257)])
    assert.throws(() => svgToLatex(frame(''), { assetPrefix }), /relative ASCII directory/);
  assert.doesNotThrow(() => svgToLatex(frame(''), { assetPrefix: 'docs/review_diagram-1' }));
});

test('Oversized appearance buffers fail before allocating decoded raster files', () => {
  const oversized = '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"><rect width="4000" height="4000" opacity=".5"/></svg>';
  assert.throws(() => svgToLatex(oversized), /16 million pixels/);
  for (const rasterScale of [0, Infinity, 8.1]) assert.throws(() => svgToLatex(frame(''), { rasterScale }), /rasterScale/);
});

test('Nested measured text uses an asset while unknown fonts still fail before conversion', () => {
  const source = frame('<text x="28" y="72"><tspan>Upper</tspan><tspan dx="10">right</tspan></text>');
  const result = svgToLatex(source);
  assert.equal(result.glyphCount, 0);
  assert.equal(result.assets.length, 1);
  assert.equal(result.fallbacks[0].reason, 'nested text or resource paint');
  const instance = svgToLatex(frame('<defs><symbol id="mark" viewBox="0 0 24 24"><rect width="20" height="20"/></symbol></defs>' +
    '<use href="#mark" x="34" y="45" width="30" height="30"/>'));
  assert.equal(instance.assets.length, 1);
  assert.equal(instance.fallbacks[0].reason, 'embedded artwork or complex resource instance');
  assert.throws(() => svgToLatex(frame('<g opacity=".4"><text font-family="Ambient">Other face</text></g>')), /snapshot font/);
});
