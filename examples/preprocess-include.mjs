import { createMemoryIncludeResolver, parseText, preprocessText } from '@inkstick/core';

const named = process.argv[2] === 'named';
const source = '!include parts/locker.ink' + (named ? '!pickup' : '') + '\nDesk -> Locker: Scan ticket';
const fragment = 'participant "Parcel locker" as Locker';
const modules = { 'examples/parts/locker.ink': named
  ? '@startuml(id=pickup)\n' + fragment + '\n@enduml\n'
  : fragment + '\n' };
const prepared = preprocessText(source, {
  sourceName: 'examples/intake.ink', include: createMemoryIncludeResolver(modules),
});
if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
console.log(JSON.stringify(parseText(prepared.value.source), null, 2));
