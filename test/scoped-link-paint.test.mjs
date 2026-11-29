import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/scoped-link-paint.json', import.meta.url), 'utf8'));

function anchor(svg, href) {
  const candidates = [...svg.matchAll(/<a\b([^>]*?)>[\s\S]*?<\/a>/g)];
  const link = candidates.find((match) => match[1].includes('href="' + href + '"') && /<text\b/.test(match[0]));
  assert.ok(link, href);
  return link[0];
}

for (const renderer of rendererNames) {
  const options = { renderer, metadata: false };

  test(`${renderer} paints linked Class members and document captions by their scope`, async () => {
    const { svg } = await render(example, options);
    const member = anchor(svg, 'https://example.test/permit');
    assert.match(member, /fill="#934168"/);
    assert.match(member, /stroke="#934168" fill="none" stroke-width="2"/);
    const document = anchor(svg, 'https://example.test/checklist');
    assert.match(document, /fill="#853621"/);
    assert.doesNotMatch(document, /<path/);
    const owner = anchor(svg, 'https://example.test/register');
    assert.match(owner, /fill="#335542"/);
    assert.doesNotMatch(owner, /#934168/);
  });

  test(`${renderer} resolves conditional link ink on its own surface`, async () => {
    const inspection = {
      ...example, colorScheme: 'dark', caption: undefined,
      nodes: [
        { id: 'Desk', kind: 'class', label: '[[https://example.test/permit Read permit]]',
          style: { background: '#fbf4e1', text: { hyperlinkColor: { kind: 'conditional-color', light: '#8a2d61', dark: '#71c1ef' } } } },
        example.nodes[1],
      ],
    };
    const lightPanel = await render(inspection, options);
    assert.match(anchor(lightPanel.svg, 'https://example.test/permit'), /fill="#8a2d61"/);
    inspection.nodes[0].style.background = '#203047';
    const darkPanel = await render(inspection, options);
    assert.match(anchor(darkPanel.svg, 'https://example.test/permit'), /fill="#71c1ef"/);
    assert.deepEqual(darkPanel.layout.edges[0].points, lightPanel.layout.edges[0].points);
  });

  test(`${renderer} preserves a scoped Sequence link and its ordinary caption paint`, async () => {
    const model = {
      type: 'sequence', textFormat: 'creole',
      participants: [{ id: 'Desk', kind: 'participant' }, { id: 'Register', kind: 'participant' }],
      events: [{ type: 'message', from: 'Desk', to: 'Register',
        label: 'Track [[https://example.test/permit Read permit]]',
        style: { text: { color: '#335542', hyperlinkColor: '#934168', hyperlinkUnderline: 0 } } }],
    };
    const { svg } = await render(model, options);
    assert.match(svg, /fill="#335542"[^>]*>Track /);
    const link = anchor(svg, 'https://example.test/permit');
    assert.match(link, /fill="#934168"/);
    assert.doesNotMatch(link, /<path/);
  });
}
