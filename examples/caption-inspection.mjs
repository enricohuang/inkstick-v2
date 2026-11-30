import { diagram, render, textContentPlainText } from '@inkstick/core';

const model = diagram('class')
  .class('Receipt', 'Signed parcel receipt')
  .class('Archive', 'Receipt archive')
  .depend('Receipt', 'Archive')
  .build();
const { layout } = await render(model);

for (const { node, header } of layout.nodes) {
  const caption = header.map(row => textContentPlainText(row.text)).join('\n');
  process.stdout.write(JSON.stringify({ id: node.id, caption }) + '\n');
}
