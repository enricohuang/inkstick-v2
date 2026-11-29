import { readFile } from 'node:fs/promises';
import { parseSequenceText, render } from '@inkstick/core';

const source = await readFile(new URL('sequence-numbering-territory.ink', import.meta.url), 'utf8');
const model = parseSequenceText(source, { runtime: { locale: 'de-DE' } });
const { layout } = await render(model, { renderer: 'inkstick', metadata: false });
for (const row of layout.rows) {
  if (row.event.type === 'message') console.log(row.lines.join(' '));
}
