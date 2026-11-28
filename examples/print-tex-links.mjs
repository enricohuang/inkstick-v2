import { renderLatex } from '@inkstick/core';

const source = 'Clerk -> Desk: [[https://example.test/guide Open guide]]\n' +
  'Desk --> Clerk: [[latex://handoff-result Pickup result]]';
const drawing = await renderLatex(source, { renderer: 'excalidraw', preamble: false });
process.stdout.write(drawing.tex);
