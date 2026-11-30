import { compileTextAsync, DiagramError } from '@inkstick/core';

const source = '!include schedule.ink\nclass Dispatch';
const compiled = await compileTextAsync(source, {
  sourceName: 'dispatch.ink',
  include: async ({ target }) => target === 'schedule.ink'
    ? { id: 'schedule.ink', source: 'title Gate schedule <img:status.svg>' } : undefined,
  image: async ({ source }) => source === 'status.svg'
    ? '<svg viewBox="0 0 9 9"><circle cx="4.5" cy="4.5" r="3" fill="#406559"/></svg>' : undefined,
});
if (!compiled.ok) throw new DiagramError(compiled.diagnostics, compiled.logs);
console.log(JSON.stringify({
  images: compiled.input.images,
  origin: compiled.sourceMap['images.status.svg'],
}, null, 2));
