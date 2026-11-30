import { compileText, DiagramError, render } from '@inkstick/core';

const assets = {
  'dock.svg': '<svg viewBox="0 0 12 9"><path d="M1 1h8v6H1z" fill="#305d75"/></svg>',
};
const document = 'title Approaching <img:dock.svg>\nclass Dock';
const compiled = compileText(document, { image: ({ source }) => assets[source] });
if (!compiled.ok) throw new DiagramError(compiled.diagnostics, compiled.logs);
const { svg } = await render(compiled.input);
console.log(svg);
