import { createMemoryIncludeResolver, parseText, preprocessText } from '@inkstick/core';

const source = '!include parts/locker.ink\nDesk -> Locker: Scan ticket';
const modules = { 'examples/parts/locker.ink': 'participant "Parcel locker" as Locker\n' };
const prepared = preprocessText(source, {
  sourceName: 'examples/intake.ink', include: createMemoryIncludeResolver(modules),
});
if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
console.log(JSON.stringify(parseText(prepared.value.source), null, 2));
