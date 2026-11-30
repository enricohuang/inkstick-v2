import { fileURLToPath } from 'node:url';
import { compileText, createFileImageResolver, DiagramError, render } from '@inkstick/core';

const baseDirectory = fileURLToPath(new URL('.', import.meta.url));
const source = 'title Seal <img:image-assets/dock-mark.svg>\nclass Dispatch';
const compiled = compileText(source, { image: createFileImageResolver({ baseDirectory }) });
if (!compiled.ok) throw new DiagramError(compiled.diagnostics, compiled.logs);
console.log((await render(compiled.input)).svg);
