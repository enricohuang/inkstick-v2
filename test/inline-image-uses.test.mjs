import assert from 'node:assert/strict';
import test from 'node:test';
import { diagramImageUses } from '@inkstick/core';

test('finds image spans in linked text and in cells using the normalized caption offsets', () => {
  const legend = {
    text: 'Dock\r\n| Bay | [[https://example.org/dock map <img:"bay map.svg"{scale=0.5}>]] |\r<code>\r<img:no.png>\r</code>',
  };
  const token = '<img:"bay map.svg"{scale=0.5}>';
  const text = legend.text.replace(/\r\n?/g, '\n');
  const offset = text.indexOf(token);
  assert.deepEqual(diagramImageUses({ textFormat: 'creole', legend }, { richOnly: true }), [{
    path: 'legend.text', reference: { source: 'bay map.svg', scale: 0.5 },
    textLocation: { line: 2, column: offset - 'Dock'.length }, offset, length: token.length,
  }]);
});

test('inherits caption format and excludes semantic identities, escapes and resource contents', () => {
  const input = {
    id: '<img:no.svg>',
    textFormat: 'plain',
    title: '<img:plain.svg>',
    header: { textFormat: 'creole', text: '~<img:escaped.svg> <img:shown.svg>' },
    images: { captured: { svg: '<img:stored.svg>' } },
    nodes: [{ id: '<img:identity.svg>', descriptionSections: [{ rows: ['<img:row.svg>'] }] }],
  };
  assert.deepEqual(diagramImageUses(input).map(use => use.reference.source), ['plain.svg', 'shown.svg', 'row.svg']);
  assert.deepEqual(diagramImageUses(input, { richOnly: true }).map(use => use.reference.source), ['shown.svg']);
});

test('a malformed caption does not prevent discovery in another field', () => {
  const uses = diagramImageUses({ title: '<img:good.svg> <img:bad.svg{scale=0}>', caption: { text: '<img:kept.png>' } });
  assert.deepEqual(uses.map(use => use.reference.source), ['kept.png']);
});
