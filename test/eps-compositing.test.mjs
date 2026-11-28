import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { svgToEps, svgToPng } from '@inkstick/core';

const frame = (body, width = 160, height = 120) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`;
const patches = eps => [...eps.matchAll(/\/ImageType 1 \/Width (\d+) \/Height (\d+)[^>]*>> image\n([0-9a-f\n]+)>/g)].map(([, w, h, body]) => ({
  width: Number(w), height: Number(h), rgb: inflateSync(Buffer.from(body.replace(/\s/g, ''), 'hex')),
}));
const islandCount = eps => Number(eps.match(/% Inkstick-Compositing-Islands: (\d+)/)?.[1]);
const asset = source => 'data:image/svg+xml;base64,' + Buffer.from(source).toString('base64');
const pixel = (patch, x, y) => [...patch.rgb.subarray((y * patch.width + x) * 3, (y * patch.width + x + 1) * 3)];

test('partial paint composites premultiplied colors over white without darkening twice', () => {
  const source = frame('<rect x="10" y="12" width="20" height="15" fill="#ff000080"/>');
  const eps = svgToEps(source, { rasterScale: 1 });
  assert.equal(islandCount(eps), 1);
  const [region] = patches(eps);
  assert.deepEqual([region.width, region.height], [24, 19]);
  assert.deepEqual(pixel(region, 10, 10), [255, 127, 127]);
  assert.deepEqual(pixel(region, 0, 0), [255, 255, 255]);
});

test('overlapping composite regions include earlier and later opaque ink', () => {
  const scene = '<rect width="160" height="120" fill="lime"/>' +
    '<rect x="20" y="12" width="55" height="36" fill="red" opacity="0.5"/>' +
    '<rect x="62" y="22" width="27" height="40" fill="blue" opacity="0.5"/>' +
    '<path d="M13 30H140" stroke="black" stroke-width="4"/>' +
    '<text x="110" y="82">Receipt</text>';
  const eps = svgToEps(frame(scene), { text: 'selectable', rasterScale: 1 });
  assert.equal(islandCount(eps), 1);
  const [region] = patches(eps);
  assert.deepEqual([region.width, region.height], [73, 54]);
  assert.deepEqual(pixel(region, 20, 20), [0, 0, 0]);
  assert.deepEqual(pixel(region, 10, 10), [128, 128, 0]);
  assert.match(eps, /<[0-9a-f]{2}> show/);
});

test('group transforms keep separate composite crops inside the viewport', () => {
  const grouped = '<g transform="translate(15 10) scale(2)" opacity=".75"><rect width="10" height="10" fill="red"/></g>';
  const offEdge = '<rect x="155" y="114" width="18" height="12" fill="#0000ff80"/>';
  const composite = svgToEps(frame(grouped + offEdge), { rasterScale: 1 });
  assert.equal(islandCount(composite), 2);
  assert.deepEqual(patches(composite).map(region => [region.width, region.height]), [[24, 24], [7, 8]]);
});

test('multiple clip silhouettes preserve a transparent gap in the flattened crop', () => {
  const clips = '<defs><clipPath id="windows"><rect x="10" y="10" width="16" height="25"/>' +
    '<rect x="44" y="10" width="16" height="25"/></clipPath></defs>';
  const inside = '<rect x="5" y="5" width="60" height="35" fill="blue" clip-path="url(#windows)"/>';
  const [region] = patches(svgToEps(frame(clips + inside), { rasterScale: 1 }));
  assert.deepEqual(pixel(region, 11, 11), [0, 0, 255]);
  assert.deepEqual(pixel(region, 33, 11), [255, 255, 255]);
  assert.deepEqual(pixel(region, 46, 11), [0, 0, 255]);
});

test('a filter reserves its authored effect region in the local viewport', () => {
  const filter = '<defs><filter id="offset" filterUnits="userSpaceOnUse" x="5" y="7" width="88" height="69"><feOffset dx="25" dy="10"/></filter></defs>';
  const scene = '<rect x="10" y="12" width="22" height="26" fill="green" filter="url(#offset)"/>';
  const [region] = patches(svgToEps(frame(filter + scene), { rasterScale: 1 }));
  assert.deepEqual([region.width, region.height], [92, 73]);
  assert.deepEqual(pixel(region, 40, 22), [0, 128, 0]);
  assert.deepEqual(pixel(region, 11, 11), [255, 255, 255]);
});

test('embedded SVG and PNG images retain their local colors and independent placement', () => {
  const marker = frame('<rect width="12" height="12" fill="#ff8000"/>', 12, 12);
  const png = 'data:image/png;base64,' + svgToPng(marker).toString('base64');
  const source = frame(`<image href="${asset(marker)}" x="11" y="10" width="20" height="20"/>` +
    `<image href="${png}" x="70" y="74" width="20" height="20"/>`);
  const eps = svgToEps(source, { rasterScale: 1 });
  const [region] = patches(eps);
  assert.equal(islandCount(eps), 1);
  assert.deepEqual(pixel(region, 10, 10), [255, 128, 0]);
  assert.match(eps, /\[1 0 0 1 11 10\] concat/);
  assert.match(eps, /1 0\.5019607843137255 0 setrgbcolor fill/);
});

test('reference and pixel limits apply before reading a nested resource or allocating a raster', () => {
  const external = asset(frame('<image href="https://example.org/foreign.png"/>'));
  assert.throws(() => svgToEps(frame(`<image href="${external}" width="10" height="10"/>`)), /references must be embedded/);
  assert.throws(() => svgToEps(frame(''), { rasterScale: 10 }), /rasterScale/);
  const big = frame('<rect width="180" height="150" opacity=".5"/>', 9000, 8000);
  assert.throws(() => svgToEps(big), /64 million raster pixels/);
});

test('opaque scenes and zero-opacity subtrees do not allocate a composite crop', () => {
  const zero = '<g opacity="0"><rect width="160" height="120" fill="#12345680"/></g>';
  const visible = '<path d="M10 10L45 35L10 60z" fill="#00ff00"/>';
  const svg = frame(zero + visible);
  const eps = svgToEps(svg, { rasterScale: 2 });
  assert.equal(islandCount(eps), 0);
  assert.equal(eps, svgToEps(svg, { rasterScale: 4 }));
  assert.doesNotMatch(eps, /\/ImageType/);
});
