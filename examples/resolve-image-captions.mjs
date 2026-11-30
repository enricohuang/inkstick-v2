import { compileText, DiagramError, render, resolveDiagramImages } from '@inkstick/core';

const compiled = compileText('title Gate <img:status.svg>\nclass Schedule');
if (!compiled.ok) throw new DiagramError(compiled.diagnostics, compiled.logs);
const model = await resolveDiagramImages(compiled.input, async ({ source }) => {
  if (source === 'status.svg') return '<svg viewBox="0 0 9 9"><circle cx="4.5" cy="4.5" r="3" fill="#406559"/></svg>';
}, { sourceMap: compiled.sourceMap });
const { svg } = await render(model, { metadata: true });
console.log(svg);
