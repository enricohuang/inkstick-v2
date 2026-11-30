import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { diagram, getRenderingBackend, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(readFileSync(new URL('../examples/inline-image-captions.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} embeds captured pixels and vector shapes and shares repeated definitions`, async () => {
    const { svg } = await render(example, { renderer, metadata: false });
    assert.equal((svg.match(/data-image-definition="seal\.png"/g) ?? []).length, 1);
    assert.equal((svg.match(/data-image="seal\.png"/g) ?? []).length, 2);
    assert.match(svg, /data-image="seal\.png"[^>]*scale\(0\.5 0\.5\)/);
    assert.match(svg, /data-image-definition="seal\.png"[^>]*href="data:image\/png;base64,iVBOR/);
    assert.match(svg, /data-image-definition="dock map\.svg"[^>]*href="data:image\/svg\+xml;base64,/);
    assert.match(svg, /<a href="https:\/\/example\.org\/docks"[^>]*><title>Dock map<\/title><use[^>]*data-image="dock map\.svg"[^>]*scale\(0\.75 0\.75\)/);
  });

  test(`${renderer} uses image extents and displays missing local and remote sources`, async () => {
    const backend = getRenderingBackend(renderer, 'creole', undefined, example.images);
    assert.equal(backend.text.measure('<img:"dock map.svg"{scale=0.25}>'), 4);
    assert.equal(backend.text.measure('<img:seal.png{scale=0.25}>'), 2);
    const model = diagram('class', { textFormat: 'creole', images: example.images })
      .class('Local', '<img:constructor>')
      .class('Remote', '<img:https://example.org/not-captured.png>')
      .class('Graphic', '<size:0><img:seal.png></size>');
    const { svg } = await render(model, { renderer, metadata: false });
    assert.match(svg, /\(Cannot decode\)<\/text>/);
    assert.match(svg, /\(Cannot decode: https:\/\/example\.org\/not-captured\.png\)<\/text>/);
    assert.match(svg, /data-image="seal\.png"/);
  });
}
