import { renderVdx } from '@inkstick/core';

const source = 'Clerk -> Desk: [[#ledger{Ledger overview} Open ledger]]';
const drawing = await renderVdx(source, { renderer: 'excalidraw', metadata: true });
process.stdout.write(drawing.xml);
