import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/participant-style-rules.json', import.meta.url), 'utf8'));
const svgRoot = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const textRows = (root, label) => Array.from(root.getElementsByTagName('text')).filter(text => text.textContent === label);

test('participant stereotypes admit text rules and reject shape paint', () => {
  const input = { ...sample, styleRules: [{ selector: { target: 'participant-stereotype' }, style: { background: 'red' } }] };
  assert.equal(validate(input).ok, false);
});

for (const renderer of rendererNames) {
  test(renderer + ' matches participant and stereotype selectors without cloning authored metadata', async () => {
    const image = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(image.svg).model, validate(sample).diagram);
    const root = svgRoot(image.svg);
    const head = textRows(root, 'Dispatch desk'), stereotype = textRows(root, '«Perishable»');
    assert.equal(head.length, 2);
    assert.equal(stereotype.length, 2);
    assert.ok(head.every(node => node.getAttribute('font-size') === '24' && node.getAttribute('fill') === '#28546d'));
    assert.ok(stereotype.every(node => node.getAttribute('font-size') === '16' && node.getAttribute('fill') === '#8e3a60'));
    assert.ok(textRows(root, 'Cold-chain gate').every(node => node.getAttribute('font-size') === '18'));
    assert.ok(Array.from(root.getElementsByTagName('path')).filter(path => path.getAttribute('fill') === '#dceef5').length >= 2);
  });

  test(renderer + ' gives inline participant typography precedence and applies color-scheme scopes', async () => {
    const input = {
      ...sample,
      colorScheme: 'dark',
      styleRules: [...sample.styleRules, {
        colorScheme: 'dark', selector: { target: 'participant', id: 'Desk' },
        style: { background: '#264154' },
      }],
      participants: [
        { ...sample.participants[0], style: { text: { size: 23 } }, stereotypeTextStyle: { color: '#e3bfaa' } },
        sample.participants[1],
      ],
    };
    const root = svgRoot((await render(input, { renderer })).svg);
    const head = textRows(root, 'Dispatch desk'), stereotype = textRows(root, '«Perishable»');
    assert.equal(head.length, 2);
    assert.equal(stereotype.length, 2);
    assert.ok(head.every(node => node.getAttribute('font-size') === '23'));
    assert.ok(stereotype.every(node => node.getAttribute('font-size') === '23' && node.getAttribute('fill') === '#e3bfaa'));
    assert.ok(Array.from(root.getElementsByTagName('path')).filter(path => path.getAttribute('fill') === '#264154').length >= 2);
  });
}
