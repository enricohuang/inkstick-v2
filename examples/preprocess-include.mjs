import { createMemoryIncludeResolver, parseText } from '@inkstick/core';

const named = process.argv[2] === 'named';
const source = '!include parts/locker.ink' + (named ? '!pickup' : '') + '\nDesk -> Locker: Scan ticket';
const fragment = 'participant "Parcel locker" as Locker';
const modules = { 'examples/parts/locker.ink': named
  ? '@startuml(id=pickup)\n' + fragment + '\n@enduml\n'
  : fragment + '\n' };
const result = parseText(source, {
  sourceName: 'examples/intake.ink', include: createMemoryIncludeResolver(modules),
});
console.log(JSON.stringify(result, null, 2));
