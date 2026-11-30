import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { diagram, getRenderingBackend, render, rendererNames, svgSprite } from '@inkstick/core';

const example = JSON.parse(readFileSync(new URL('../examples/svg-sprite-captions.json', import.meta.url), 'utf8'));
const embedded = svg => [...svg.matchAll(/data-sprite-definition="([^"]+)" data-sprite-kind="svg"[^>]*href="data:image\/svg\+xml;base64,([^"]+)"/g)]
  .map(([, name, encoded]) => ({ name, xml: Buffer.from(encoded, 'base64').toString('utf8') }));

test('a vector sprite contributes fractional advance and zero-size sprites disappear', () => {
  const { text } = getRenderingBackend('inkstick', 'creole', example.sprites);
  assert.equal(text.measure('<$inbound*0.25>', 19.5), 6.75);
  assert.equal(text.measure('<$inbound*0>', 19.5), 0);
});

for (const renderer of rendererNames) {
  test(renderer + ' isolates similarly named SVG paint servers and recolors only the explicit tint', async () => {
    const { svg } = await render(example, { renderer, metadata: false });
    assert.equal(Array.from(svg.matchAll(/<use\b[^>]*data-sprite=/g)).length, 3);
    assert.doesNotMatch(svg, /id="tone"|id="signal"/);
    const images = embedded(svg);
    assert.deepEqual(images.map(({ name }) => name), ['inbound', 'outbound', 'inbound']);
    assert.match(images[0].xml, /stop-color="#347569"/);
    assert.match(images[1].xml, /stop-color="#bf733d"/);
    assert.match(images[2].xml, /stop-color="#000080"/);
    for (const { xml } of images) assert.match(xml, /<linearGradient/);
  });

  test(renderer + ' outlines authored SVG resource text with a bundled face', async () => {
    const vector = svgSprite('<svg viewBox="0 0 40 18"><text x="1" y="14" font-family="monospace" font-size="12">Bay</text></svg>');
    const model = diagram('sequence', { textFormat: 'creole', sprites: { vector } })
      .participant('Intake').participant('Dispatch').message('Intake', 'Dispatch', '<$vector>');
    const { svg } = await render(model, { renderer, metadata: false });
    const [image] = embedded(svg);
    assert.match(image.xml, /<path\b/);
    assert.doesNotMatch(image.xml, /<text\b|@font-face/);
  });
}
